import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  ChairState,
  ClientMessage,
  MusicTrack,
  OwnerRoomSummary,
  PlayerState,
  PublicRoomListItem,
  RoomState,
  ServerMessage,
  WinnerEntry,
  WinnerHistoryRecord,
} from './src/shared/types.ts';
import { PLAYER_COLORS } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ROUND_INTRO_MS = 1800;
const ROUND_RESULT_MS = 2800;
const GRAB_DEADLINE_MS = 12000;
const DISCONNECT_GRACE_MS = 1500;
const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000;
const OWNER_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

interface InternalRoom extends RoomState {
  effectiveWinnerCount: number;
  createdAt: number;
  lastActivityAt: number;
  regTimer: NodeJS.Timeout | null;
  phaseTimer: NodeJS.Timeout | null;
  botTimers: NodeJS.Timeout[];
  disconnectTimers: Map<string, NodeJS.Timeout>;
  sockets: Map<string, WebSocket>;
}

const rooms = new Map<string, InternalRoom>();
const searchCache = new Map<string, { expiresAt: number; tracks: MusicTrack[] }>();
let winnerHistory: WinnerHistoryRecord[] = [];
let nextLinkNumber = 1;

// Owner auth state (never hardcoded secrets)
let claimedOwnerHash: { salt: string; hash: string } | null = null;
const ownerSessions = new Map<string, number>(); // token -> expiresAt

function getEnvOwnerPasscode(): string {
  return (process.env.OWNER_PASSCODE || '').trim();
}

function isOwnerPasswordConfigured(): boolean {
  return Boolean(getEnvOwnerPasscode()) || claimedOwnerHash !== null;
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return { salt, hash: derived };
}

function safeEqualString(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function verifyOwnerPassword(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  const envPass = getEnvOwnerPasscode();
  if (envPass) {
    return safeEqualString(trimmed, envPass);
  }
  if (!claimedOwnerHash) return false;
  const attempt = hashPassword(trimmed, claimedOwnerHash.salt);
  return safeEqualString(attempt.hash, claimedOwnerHash.hash);
}

function issueOwnerToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  ownerSessions.set(token, Date.now() + OWNER_TOKEN_TTL_MS);
  return token;
}

function isValidOwnerBearer(req: express.Request): boolean {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return false;
  const token = header.slice(7).trim();
  const expiresAt = ownerSessions.get(token);
  if (!expiresAt || expiresAt < Date.now()) {
    ownerSessions.delete(token);
    return false;
  }
  return true;
}

function formatRoomSlug(num: number): string {
  return `warkursigame${String(num).padStart(2, '0')}`;
}

function allocateRoomCode(): string {
  while (true) {
    const candidate = formatRoomSlug(nextLinkNumber);
    nextLinkNumber++;
    if (!rooms.has(candidate)) {
      return candidate;
    }
  }
}

function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32);
}

function generateId(): string {
  return crypto.randomBytes(8).toString('hex');
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function isSafeHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function makeUniqueName(room: InternalRoom, desiredName: string): string {
  const base = sanitizeText(desiredName, 18) || 'Pemain';
  const existing = new Set(room.players.map((p) => p.name.toLowerCase()));
  if (!existing.has(base.toLowerCase())) {
    return base;
  }
  let counter = 2;
  while (existing.has(`${base} ${counter}`.toLowerCase())) {
    counter++;
  }
  return `${base} ${counter}`.slice(0, 22);
}

// Strip deviceId before broadcasting so device IDs stay private to the server
function serializePlayerPublic(p: PlayerState): PlayerState {
  return {
    id: p.id,
    name: p.name,
    color: p.color,
    accentColor: p.accentColor,
    isHost: p.isHost,
    isBot: Boolean(p.isBot),
    connected: p.connected,
    readyAudio: p.readyAudio,
    alive: p.alive,
    chairIndex: p.chairIndex,
    eliminatedRound: p.eliminatedRound,
    winnerRank: p.winnerRank,
    joinedAt: p.joinedAt,
    orbitAngleOffset: p.orbitAngleOffset,
  };
}

function serializeRoom(room: InternalRoom): RoomState {
  return {
    code: room.code,
    roomName: room.roomName || room.hostName,
    hostId: room.hostId,
    hostName: room.hostName,
    winnerCount: room.winnerCount,
    maxPlayers: room.maxPlayers,
    prizes: [...room.prizes],
    regDurationMin: room.regDurationMin,
    allowEarlyClose: room.allowEarlyClose,
    regEndsAt: room.regEndsAt,
    registrationClosed: room.registrationClosed,
    track: { ...room.track },
    phase: room.phase,
    round: room.round,
    isWinnerZone: room.isWinnerZone,
    players: room.players.map(serializePlayerPublic),
    chairs: room.chairs.map((c) => ({ ...c })),
    musicStartAt: room.musicStartAt,
    musicStopAt: room.musicStopAt,
    trackOffsetSec: room.trackOffsetSec,
    grabDeadlineAt: room.grabDeadlineAt,
    roundIntroEndsAt: room.roundIntroEndsAt,
    roundResultEndsAt: room.roundResultEndsAt,
    lastEliminatedIds: [...room.lastEliminatedIds],
    lastEliminatedNames: [...room.lastEliminatedNames],
    lastEventMessage: room.lastEventMessage,
    serverNow: Date.now(),
  };
}

function sendTo(ws: WebSocket | undefined, msg: ServerMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // ignore closed socket errors
  }
}

function broadcast(room: InternalRoom, msg: ServerMessage): void {
  const payload = JSON.stringify(msg);
  for (const ws of room.sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(payload);
      } catch {
        // ignore closed socket errors
      }
    }
  }
}

function clearTimers(room: InternalRoom): void {
  if (room.regTimer) {
    clearTimeout(room.regTimer);
    room.regTimer = null;
  }
  if (room.phaseTimer) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
  }
  if (room.botTimers.length > 0) {
    for (const t of room.botTimers) clearTimeout(t);
    room.botTimers = [];
  }
}

const BOT_NAMES = ['Budi', 'Siti', 'Raka', 'Dewi', 'Agus', 'Nina', 'Tono', 'Lila', 'Joko', 'Tari'];

function addBotToRoom(room: InternalRoom): PlayerState | null {
  if (room.players.length >= room.maxPlayers) return null;
  const usedNames = new Set(room.players.map((p) => p.name.toLowerCase()));
  const baseName =
    BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase())) ||
    `Bot${room.players.filter((p) => p.isBot).length + 1}`;
  const finalName = makeUniqueName(room, baseName);
  const colorPick = PLAYER_COLORS[room.players.length % PLAYER_COLORS.length];

  const bot: PlayerState = {
    id: `bot_${generateId()}`,
    name: finalName,
    color: colorPick.body,
    accentColor: colorPick.accent,
    isHost: false,
    isBot: true,
    connected: true,
    readyAudio: true,
    alive: true,
    chairIndex: null,
    eliminatedRound: null,
    winnerRank: null,
    joinedAt: Date.now(),
    orbitAngleOffset: room.players.length * 0.5,
  };
  room.players.push(bot);
  room.lastActivityAt = Date.now();
  room.lastEventMessage = `${finalName} (BOT TES) masuk ruangan!`;
  return bot;
}

function scheduleBotGrabs(room: InternalRoom): void {
  const bots = getAlivePlayers(room).filter((p) => p.isBot && p.chairIndex === null);
  for (const bot of bots) {
    // Human-like reaction delay between 650ms and 2400ms so player can fairly race them
    const delayMs = Math.floor(650 + Math.random() * 1750);
    const timer = setTimeout(() => {
      if (room.phase !== 'GRAB_CHAIRS') return;
      const liveBot = room.players.find((p) => p.id === bot.id);
      if (!liveBot || !liveBot.alive || liveBot.chairIndex !== null) return;
      const openChairs = room.chairs.filter((c) => c.takenByPlayerId === null);
      if (openChairs.length === 0) return;

      const pick = openChairs[Math.floor(Math.random() * openChairs.length)];
      pick.takenByPlayerId = liveBot.id;
      pick.takenByName = liveBot.name;
      pick.takenAt = Date.now();
      liveBot.chairIndex = pick.index;
      room.lastActivityAt = Date.now();

      broadcast(room, {
        type: 'CHAIR_TAKEN',
        chairIndex: pick.index,
        playerId: liveBot.id,
        playerName: liveBot.name,
        room: serializeRoom(room),
      });

      if (room.chairs.every((c) => c.takenByPlayerId !== null)) {
        resolveRound(room);
      }
    }, delayMs);
    room.botTimers.push(timer);
  }
}

function scheduleRegistrationClose(room: InternalRoom): void {
  if (room.regTimer) clearTimeout(room.regTimer);
  const delay = Math.max(0, room.regEndsAt - Date.now());
  room.regTimer = setTimeout(() => {
    room.regTimer = null;
    if (room.phase !== 'LOBBY' || room.registrationClosed) return;
    closeRegistration(room);
  }, delay);
}

function getConnectedPlayers(room: InternalRoom): PlayerState[] {
  return room.players.filter((p) => p.connected);
}

function getAlivePlayers(room: InternalRoom): PlayerState[] {
  return room.players.filter((p) => p.alive);
}

function getMinPlayersToStart(room: InternalRoom): number {
  return Math.max(2, room.winnerCount + 1);
}

function getInsufficientPlayersMessage(room: InternalRoom): string {
  const minPlayers = getMinPlayersToStart(room);
  return `Pemain kurang, butuh minimal ${minPlayers} pemain untuk ${room.winnerCount} pemenang`;
}

function areAllReady(room: InternalRoom): boolean {
  const connected = getConnectedPlayers(room);
  const minPlayers = getMinPlayersToStart(room);
  return connected.length >= minPlayers && connected.every((p) => p.readyAudio);
}

function closeRegistration(room: InternalRoom): void {
  if (room.phase !== 'LOBBY') return;
  room.lastActivityAt = Date.now();
  if (room.regTimer) {
    clearTimeout(room.regTimer);
    room.regTimer = null;
  }

  const connected = getConnectedPlayers(room);
  const minPlayers = getMinPlayersToStart(room);
  if (connected.length < minPlayers) {
    // Keep registration open so more players can join until minimum requirement is met
    room.registrationClosed = false;
    room.phase = 'LOBBY';
    room.lastEventMessage = getInsufficientPlayersMessage(room);
    broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
    return;
  }

  room.registrationClosed = true;
  if (areAllReady(room)) {
    startMatch(room);
  } else {
    room.phase = 'WAITING_READY';
    room.lastEventMessage = 'Pendaftaran ditutup! Pencet SIAP, NYALAKAN SUARA!';
    broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
  }
}

function startMatch(room: InternalRoom, forceAllConnected = false): void {
  clearTimers(room);
  room.lastActivityAt = Date.now();

  const minPlayers = getMinPlayersToStart(room);
  const participants = forceAllConnected
    ? room.players.filter((p) => p.connected)
    : room.players.filter((p) => p.connected && p.readyAudio);
  if (participants.length < minPlayers) {
    room.registrationClosed = false;
    room.phase = 'LOBBY';
    room.lastEventMessage = getInsufficientPlayersMessage(room);
    broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
    return;
  }

  room.registrationClosed = true;
  for (const p of room.players) {
    const isIn = forceAllConnected ? p.connected : p.connected && p.readyAudio;
    p.alive = isIn;
    if (isIn && forceAllConnected) {
      p.readyAudio = true;
    }
    p.chairIndex = null;
    p.eliminatedRound = null;
    p.winnerRank = null;
  }

  room.effectiveWinnerCount = Math.min(room.winnerCount, participants.length);
  room.round = 1;
  room.trackOffsetSec = 0;
  room.isWinnerZone = participants.length <= room.effectiveWinnerCount;
  room.lastEliminatedIds = [];
  room.lastEliminatedNames = [];
  startRound(room);
}

function createChairs(count: number): ChairState[] {
  const arr: ChairState[] = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      index: i,
      takenByPlayerId: null,
      takenByName: null,
      takenAt: null,
    });
  }
  return arr;
}

function startRound(room: InternalRoom): void {
  clearTimers(room);
  room.lastActivityAt = Date.now();

  const alive = getAlivePlayers(room);
  if (alive.length <= 1) {
    finishMatch(room);
    return;
  }

  if (alive.length <= room.effectiveWinnerCount) {
    room.isWinnerZone = true;
  }

  for (const p of room.players) {
    p.chairIndex = null;
  }

  const chairCount = Math.max(1, alive.length - 1);
  room.chairs = createChairs(chairCount);
  room.phase = 'ROUND_INTRO';
  room.musicStartAt = null;
  room.musicStopAt = null;
  room.grabDeadlineAt = null;
  room.roundIntroEndsAt = Date.now() + ROUND_INTRO_MS;
  room.roundResultEndsAt = null;
  room.lastEventMessage = room.isWinnerZone
    ? `RONDE PENENTUAN JUARA!`
    : `RONDE ${room.round} · ${chairCount} KURSI`;

  broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });

  room.phaseTimer = setTimeout(() => {
    room.phaseTimer = null;
    startMusicPhase(room);
  }, ROUND_INTRO_MS);
}

function startMusicPhase(room: InternalRoom): void {
  clearTimers(room);
  const alive = getAlivePlayers(room);
  if (alive.length <= 1) {
    finishMatch(room);
    return;
  }

  const playDurationMs = Math.floor(4000 + Math.random() * 6000);
  const now = Date.now();

  room.phase = 'PLAYING_MUSIC';
  room.musicStartAt = now;
  room.musicStopAt = now + playDurationMs;
  room.roundIntroEndsAt = null;
  room.grabDeadlineAt = null;
  room.lastEventMessage = 'Musik jalan! Jangan tap dulu...';
  room.lastActivityAt = now;

  broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });

  room.phaseTimer = setTimeout(() => {
    room.phaseTimer = null;
    stopMusicAndStartGrab(room);
  }, playDurationMs);
}

function stopMusicAndStartGrab(room: InternalRoom): void {
  clearTimers(room);
  if (room.phase !== 'PLAYING_MUSIC') return;

  const now = Date.now();
  const durationSec = room.musicStartAt
    ? Math.max(0, (now - room.musicStartAt) / 1000)
    : 0;
  const previewLen = Math.max(5, room.track.previewDurationSec || 29.8);
  room.trackOffsetSec = (room.trackOffsetSec + durationSec) % previewLen;

  room.phase = 'GRAB_CHAIRS';
  room.grabDeadlineAt = now + GRAB_DEADLINE_MS;
  room.lastEventMessage = 'REBUTAN! PILIH KURSIMU SECEPATNYA!';
  room.lastActivityAt = now;

  broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
  scheduleBotGrabs(room);

  room.phaseTimer = setTimeout(() => {
    room.phaseTimer = null;
    resolveRound(room);
  }, GRAB_DEADLINE_MS);
}

function resolveRound(room: InternalRoom): void {
  clearTimers(room);
  if (room.phase === 'ROUND_RESULT' || room.phase === 'FINISHED') return;

  const aliveBefore = getAlivePlayers(room);
  const withoutChair = aliveBefore.filter((p) => p.chairIndex === null);

  const eliminatedIds: string[] = [];
  const eliminatedNames: string[] = [];

  if (withoutChair.length > 0) {
    let currentRankSlot = aliveBefore.length;
    for (const p of withoutChair) {
      p.alive = false;
      p.eliminatedRound = room.round;
      if (currentRankSlot <= room.effectiveWinnerCount) {
        p.winnerRank = currentRankSlot;
      }
      currentRankSlot--;
      eliminatedIds.push(p.id);
      eliminatedNames.push(p.name);
    }
  }

  room.lastEliminatedIds = eliminatedIds;
  room.lastEliminatedNames = eliminatedNames;
  room.phase = 'ROUND_RESULT';
  room.grabDeadlineAt = null;
  room.roundResultEndsAt = Date.now() + ROUND_RESULT_MS;
  room.lastActivityAt = Date.now();

  if (eliminatedNames.length > 0) {
    const first = eliminatedNames[0];
    const rankPlayer = room.players.find((p) => p.id === eliminatedIds[0]);
    if (rankPlayer?.winnerRank) {
      room.lastEventMessage =
        eliminatedNames.length === 1
          ? `${first} masuk podium JUARA ${rankPlayer.winnerRank}!`
          : `${eliminatedNames.join(', ')} masuk zona juara!`;
    } else {
      room.lastEventMessage =
        eliminatedNames.length === 1
          ? `${first} GUGUR!`
          : `${eliminatedNames.join(', ')} GUGUR!`;
    }
  } else {
    room.lastEventMessage = 'Ronde selesai!';
  }

  broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });

  room.phaseTimer = setTimeout(() => {
    room.phaseTimer = null;
    const remaining = getAlivePlayers(room);
    if (remaining.length <= 1) {
      finishMatch(room);
    } else {
      room.round += 1;
      if (remaining.length <= room.effectiveWinnerCount) {
        room.isWinnerZone = true;
      }
      startRound(room);
    }
  }, ROUND_RESULT_MS);
}

function finishMatch(room: InternalRoom): void {
  clearTimers(room);
  const targetWinners = Math.min(room.winnerCount, room.players.length);

  // Deduplicate any pre-assigned ranks first
  const usedRanks = new Set<number>();
  for (const p of room.players) {
    if (p.winnerRank !== null) {
      if (p.winnerRank >= 1 && p.winnerRank <= targetWinners && !usedRanks.has(p.winnerRank)) {
        usedRanks.add(p.winnerRank);
      } else {
        p.winnerRank = null;
      }
    }
  }

  // Surviving player(s) take the top remaining rank(s) starting from 1
  const alive = getAlivePlayers(room);
  for (const p of alive) {
    if (p.winnerRank !== null) continue;
    for (let rank = 1; rank <= targetWinners; rank++) {
      if (!usedRanks.has(rank)) {
        p.winnerRank = rank;
        usedRanks.add(rank);
        break;
      }
    }
  }

  // Guarantee EVERY rank 1..targetWinners is assigned (backfill from most recently eliminated players)
  const missingRanks: number[] = [];
  for (let rank = 1; rank <= targetWinners; rank++) {
    if (!usedRanks.has(rank)) missingRanks.push(rank);
  }
  if (missingRanks.length > 0) {
    const unrankedEliminated = room.players
      .filter((p) => p.winnerRank === null)
      .sort((a, b) => (b.eliminatedRound ?? 0) - (a.eliminatedRound ?? 0));
    for (let i = 0; i < missingRanks.length && i < unrankedEliminated.length; i++) {
      unrankedEliminated[i].winnerRank = missingRanks[i];
      usedRanks.add(missingRanks[i]);
    }
  }

  room.phase = 'FINISHED';
  room.registrationClosed = true;
  room.musicStartAt = null;
  room.musicStopAt = null;
  room.grabDeadlineAt = null;
  room.roundIntroEndsAt = null;
  room.roundResultEndsAt = null;
  room.lastEventMessage = 'ROOM SELESAI';
  room.lastActivityAt = Date.now();

  // Save complete ordered winner record to history for Owner Panel
  const rankedWinners: WinnerEntry[] = room.players
    .filter((p) => p.winnerRank !== null && p.winnerRank >= 1 && p.winnerRank <= room.winnerCount)
    .sort((a, b) => (a.winnerRank ?? 99) - (b.winnerRank ?? 99))
    .slice(0, room.winnerCount)
    .map((p) => ({
      rank: p.winnerRank ?? 1,
      playerId: p.id,
      name: p.name,
      color: p.color,
      prize: room.prizes[(p.winnerRank ?? 1) - 1] || `Hadiah Juara ${p.winnerRank}`,
    }));

  if (rankedWinners.length > 0) {
    winnerHistory.unshift({
      id: generateId(),
      roomCode: room.code,
      finishedAt: Date.now(),
      trackName: room.track.trackName,
      winners: rankedWinners,
    });
    if (winnerHistory.length > 50) {
      winnerHistory = winnerHistory.slice(0, 50);
    }
  }

  broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
}

function eliminateDisconnectedPlayer(room: InternalRoom, playerId: string): void {
  const player = room.players.find((p) => p.id === playerId);
  if (!player || player.connected || !player.alive) return;

  if (
    room.phase !== 'ROUND_INTRO' &&
    room.phase !== 'PLAYING_MUSIC' &&
    room.phase !== 'GRAB_CHAIRS'
  ) {
    return;
  }

  const aliveBefore = getAlivePlayers(room);
  const rankCandidate = aliveBefore.length;

  player.alive = false;
  player.eliminatedRound = room.round;
  if (rankCandidate <= room.effectiveWinnerCount) {
    player.winnerRank = rankCandidate;
  }

  if (player.chairIndex !== null) {
    const chair = room.chairs[player.chairIndex];
    if (chair && chair.takenByPlayerId === player.id) {
      chair.takenByPlayerId = null;
      chair.takenByName = null;
      chair.takenAt = null;
    }
    player.chairIndex = null;
  }

  room.lastEliminatedIds = [player.id];
  room.lastEliminatedNames = [player.name];
  room.lastEventMessage = `${player.name} putus sinyal · GUGUR!`;
  room.lastActivityAt = Date.now();

  const remainingAlive = getAlivePlayers(room);
  if (remainingAlive.length <= 1) {
    finishMatch(room);
    return;
  }

  if (room.phase === 'ROUND_INTRO' || room.phase === 'PLAYING_MUSIC') {
    const targetChairs = Math.max(1, remainingAlive.length - 1);
    if (room.chairs.length > targetChairs) {
      room.chairs = createChairs(targetChairs);
    }
    broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
    return;
  }

  const openChairs = room.chairs.filter((c) => c.takenByPlayerId === null).length;
  if (openChairs === 0) {
    resolveRound(room);
    return;
  }

  const aliveWithoutChair = remainingAlive.filter((p) => p.chairIndex === null).length;
  if (aliveWithoutChair <= 0) {
    resolveRound(room);
    return;
  }

  broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
}

function destroyRoom(code: string, message: string): boolean {
  const room = rooms.get(code);
  if (!room) return false;
  clearTimers(room);
  for (const t of room.disconnectTimers.values()) clearTimeout(t);
  room.disconnectTimers.clear();
  broadcast(room, { type: 'ROOM_DELETED', message });
  for (const ws of room.sockets.values()) {
    try {
      ws.close();
    } catch {
      // ignore
    }
  }
  room.sockets.clear();
  rooms.delete(code);
  return true;
}

function validateAndNormalizeTrack(raw: unknown): MusicTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const trackId = sanitizeText(obj.trackId, 64);
  const trackName = sanitizeText(obj.trackName, 120);
  const artistName = sanitizeText(obj.artistName, 120);
  const artworkUrl = isSafeHttpsUrl(obj.artworkUrl) ? obj.artworkUrl : '';
  const previewUrl = isSafeHttpsUrl(obj.previewUrl) ? obj.previewUrl : '';
  const durationMs =
    typeof obj.durationMs === 'number' && Number.isFinite(obj.durationMs)
      ? Math.max(0, Math.min(obj.durationMs, 3600000))
      : 30000;
  const previewDurationSec =
    typeof obj.previewDurationSec === 'number' && Number.isFinite(obj.previewDurationSec)
      ? Math.max(10, Math.min(obj.previewDurationSec, 60))
      : 29.5;

  if (!trackName || !artistName) return null;
  return {
    trackId: trackId || crypto.randomBytes(6).toString('hex'),
    trackName,
    artistName,
    artworkUrl,
    previewUrl,
    durationMs,
    previewDurationSec,
  };
}

interface ItunesSearchResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

async function fetchItunesSongs(query: string, country?: string): Promise<MusicTrack[]> {
  const params = new URLSearchParams({
    term: query,
    media: 'music',
    entity: 'song',
    limit: '15',
  });
  if (country) {
    params.set('country', country);
  }
  const url = `https://itunes.apple.com/search?${params.toString()}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'WarKursiGame/1.0',
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: ItunesSearchResult[] };
    const results = Array.isArray(data.results) ? data.results : [];
    const tracks: MusicTrack[] = [];
    for (const item of results) {
      if (!item.trackName || !item.artistName || !item.previewUrl) continue;
      if (!isSafeHttpsUrl(item.previewUrl)) continue;
      const rawArt = item.artworkUrl100 || item.artworkUrl60 || '';
      const hiResArt = isSafeHttpsUrl(rawArt)
        ? rawArt.replace('100x100bb', '300x300bb').replace('60x60bb', '300x300bb')
        : '';
      tracks.push({
        trackId: String(item.trackId ?? crypto.randomBytes(4).toString('hex')),
        trackName: item.trackName,
        artistName: item.artistName,
        artworkUrl: hiResArt,
        previewUrl: item.previewUrl,
        durationMs: typeof item.trackTimeMillis === 'number' ? item.trackTimeMillis : 30000,
        previewDurationSec: 29.8,
      });
    }
    return tracks;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // =========================================================================
  // OWNER PANEL ROUTES
  // =========================================================================
  app.get('/api/owner/status', (_req, res) => {
    res.json({
      needsSetup: !isOwnerPasswordConfigured(),
      source: getEnvOwnerPasscode() ? 'env' : 'claimed',
    });
  });

  app.post('/api/owner/setup', (req, res) => {
    if (getEnvOwnerPasscode() || claimedOwnerHash !== null) {
      res.status(409).json({ error: 'Sandi owner sudah diatur. Silakan masuk.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const password = typeof body?.password === 'string' ? body.password.trim() : '';
    if (password.length < 6 || password.length > 64) {
      res.status(400).json({ error: 'Sandi owner minimal 6 karakter!' });
      return;
    }
    claimedOwnerHash = hashPassword(password);
    const token = issueOwnerToken();
    res.status(201).json({ token, source: 'claimed' });
  });

  app.post('/api/owner/login', (req, res) => {
    if (!isOwnerPasswordConfigured()) {
      res.status(409).json({ error: 'Sandi owner belum diatur. Buat sandi dulu.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!verifyOwnerPassword(password)) {
      res.status(401).json({ error: 'Sandi owner salah!' });
      return;
    }
    const token = issueOwnerToken();
    res.json({ token, source: getEnvOwnerPasscode() ? 'env' : 'claimed' });
  });

  app.post('/api/owner/logout', (req, res) => {
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      ownerSessions.delete(header.slice(7).trim());
    }
    res.json({ ok: true });
  });

  app.get('/api/owner/dashboard', (req, res) => {
    if (!isValidOwnerBearer(req)) {
      res.status(401).json({ error: 'Sesi owner tidak valid.' });
      return;
    }
    const roomSummaries: OwnerRoomSummary[] = Array.from(rooms.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => ({
        code: r.code,
        roomName: r.roomName || r.hostName,
        hostName: r.hostName,
        phase: r.phase,
        playerCount: r.players.length,
        connectedCount: r.players.filter((p) => p.connected).length,
        winnerCount: r.winnerCount,
        allowEarlyClose: r.allowEarlyClose,
        registrationClosed: r.registrationClosed,
        createdAt: r.createdAt,
      }));

    res.json({
      nextLinkNumber,
      nextLinkPreview: formatRoomSlug(nextLinkNumber),
      rooms: roomSummaries,
      winnerHistory,
      ownerPasswordSource: getEnvOwnerPasscode() ? 'env' : 'claimed',
    });
  });

  app.post('/api/owner/reset-room', (req, res) => {
    if (!isValidOwnerBearer(req)) {
      res.status(401).json({ error: 'Sesi owner tidak valid.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const code = normalizeRoomCode(body?.code);
    if (code) {
      const ok = destroyRoom(code, 'Room di-reset oleh Owner.');
      if (!ok) {
        res.status(404).json({ error: 'Room tidak ditemukan.' });
        return;
      }
      res.json({ ok: true, message: `Room ${code} berhasil di-reset.` });
      return;
    }

    const allCodes = Array.from(rooms.keys());
    for (const c of allCodes) {
      destroyRoom(c, 'Semua room di-reset oleh Owner.');
    }
    res.json({ ok: true, message: `${allCodes.length} room berhasil di-reset.` });
  });

  app.post('/api/owner/reset-winners', (req, res) => {
    if (!isValidOwnerBearer(req)) {
      res.status(401).json({ error: 'Sesi owner tidak valid.' });
      return;
    }
    winnerHistory = [];
    for (const room of rooms.values()) {
      for (const p of room.players) {
        p.winnerRank = null;
      }
      broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
    }
    res.json({ ok: true, message: 'Daftar pemenang berhasil di-reset!' });
  });

  app.post('/api/owner/reset-links', (req, res) => {
    if (!isValidOwnerBearer(req)) {
      res.status(401).json({ error: 'Sesi owner tidak valid.' });
      return;
    }
    nextLinkNumber = 1;
    res.json({
      ok: true,
      nextLinkNumber,
      nextLinkPreview: formatRoomSlug(nextLinkNumber),
      message: 'Urutan link di-reset mulai dari warkursigame01!',
    });
  });

  // =========================================================================
  // MUSIC SEARCH PROXY (iTunes Search API)
  // =========================================================================
  app.get('/api/music/search', async (req, res) => {
    const q = sanitizeText(req.query.q, 80);
    if (!q || q.length < 2) {
      res.json({ tracks: [] });
      return;
    }

    const cacheKey = q.toLowerCase();
    const cached = searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ tracks: cached.tracks });
      return;
    }

    const idTracks = await fetchItunesSongs(q, 'ID');
    let merged = idTracks;
    if (merged.length < 6) {
      const globalTracks = await fetchItunesSongs(q);
      const seen = new Set(merged.map((t) => t.trackId));
      for (const gt of globalTracks) {
        if (!seen.has(gt.trackId)) {
          merged.push(gt);
          seen.add(gt.trackId);
        }
      }
    }

    const finalTracks = merged.slice(0, 15);
    searchCache.set(cacheKey, {
      expiresAt: Date.now() + 60_000,
      tracks: finalTracks,
    });
    if (searchCache.size > 100) {
      const firstKey = searchCache.keys().next().value;
      if (firstKey) searchCache.delete(firstKey);
    }

    res.json({ tracks: finalTracks });
  });

  // =========================================================================
  // ROOMS REST API
  // =========================================================================
  // Public live room list for the Home screen
  app.get('/api/rooms', (_req, res) => {
    const list: PublicRoomListItem[] = Array.from(rooms.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => ({
        code: r.code,
        roomName: r.roomName || r.hostName,
        hostName: r.hostName,
        playerCount: r.players.length,
        maxPlayers: r.maxPlayers,
        winnerCount: r.winnerCount,
        phase: r.phase,
        registrationClosed: r.registrationClosed,
        trackName: r.track.trackName,
        artworkUrl: r.track.artworkUrl,
        createdAt: r.createdAt,
      }));
    res.json({ rooms: list });
  });

  app.post('/api/rooms', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const roomName = sanitizeText(body?.roomName ?? body?.hostName, 28);
    if (!roomName) {
      res.status(400).json({ error: 'Isi nama room dulu ya!' });
      return;
    }
    const hostName = sanitizeText(body?.hostName, 18);
    if (!hostName) {
      res.status(400).json({ error: 'Isi nama kamu (host) dulu ya!' });
      return;
    }

    const deviceId = sanitizeText(body?.deviceId, 80);

    const rawMaxPlayers = Number(body?.maxPlayers);
    const maxPlayers =
      Number.isInteger(rawMaxPlayers) && rawMaxPlayers >= 2 && rawMaxPlayers <= 50
        ? rawMaxPlayers
        : 12;

    const rawWinners = Number(body?.winnerCount);
    const winnerCount =
      Number.isInteger(rawWinners) && rawWinners >= 1 && rawWinners <= 20 ? rawWinners : 1;

    const rawPrizes = Array.isArray(body?.prizes) ? body.prizes : [];
    const prizes: string[] = [];
    for (let i = 0; i < winnerCount; i++) {
      const p = sanitizeText(rawPrizes[i], 60);
      prizes.push(p || `Hadiah Juara ${i + 1}`);
    }

    const rawReg = Number(body?.regDurationMin);
    const regDurationMin =
      Number.isFinite(rawReg) && rawReg >= 1 && rawReg <= 60 ? Math.round(rawReg) : 3;

    const allowEarlyClose = true;

    const track = validateAndNormalizeTrack(body?.track);
    if (!track) {
      res.status(400).json({ error: 'Pilih 1 lagu dulu dari pencarian musik!' });
      return;
    }

    const code = allocateRoomCode();
    const hostId = generateId();
    const colorPick = PLAYER_COLORS[0];
    const now = Date.now();

    const hostPlayer: PlayerState = {
      id: hostId,
      deviceId: deviceId || undefined,
      name: hostName,
      color: colorPick.body,
      accentColor: colorPick.accent,
      isHost: true,
      connected: true,
      readyAudio: false,
      alive: true,
      chairIndex: null,
      eliminatedRound: null,
      winnerRank: null,
      joinedAt: now,
      orbitAngleOffset: 0,
    };

    const room: InternalRoom = {
      code,
      roomName,
      hostId,
      hostName,
      winnerCount,
      maxPlayers,
      prizes,
      regDurationMin,
      allowEarlyClose,
      regEndsAt: now + regDurationMin * 60_000,
      registrationClosed: false,
      track,
      phase: 'LOBBY',
      round: 0,
      isWinnerZone: false,
      players: [hostPlayer],
      chairs: [],
      musicStartAt: null,
      musicStopAt: null,
      trackOffsetSec: 0,
      grabDeadlineAt: null,
      roundIntroEndsAt: null,
      roundResultEndsAt: null,
      lastEliminatedIds: [],
      lastEliminatedNames: [],
      lastEventMessage: 'Room siap! Bagikan link ke teman-teman!',
      serverNow: now,
      effectiveWinnerCount: winnerCount,
      createdAt: now,
      lastActivityAt: now,
      regTimer: null,
      phaseTimer: null,
      botTimers: [],
      disconnectTimers: new Map(),
      sockets: new Map(),
    };

    rooms.set(code, room);
    scheduleRegistrationClose(room);

    res.status(201).json({
      code,
      playerId: hostId,
      room: serializeRoom(room),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room tidak ditemukan. Cek lagi link/kodenya!' });
      return;
    }
    const deviceId = sanitizeText(req.query.deviceId, 80);
    const existingByDevice = deviceId
      ? room.players.find((p) => p.deviceId === deviceId)
      : undefined;

    res.json({
      code: room.code,
      roomName: room.roomName || room.hostName,
      hostName: room.hostName,
      playerCount: room.players.length,
      maxPlayers: room.maxPlayers,
      winnerCount: room.winnerCount,
      allowEarlyClose: room.allowEarlyClose,
      registrationClosed: room.registrationClosed,
      phase: room.phase,
      track: room.track,
      regEndsAt: room.regEndsAt,
      serverNow: Date.now(),
      alreadyJoinedName: existingByDevice?.name ?? null,
    });
  });

  app.post('/api/rooms/:code/join', (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room tidak ditemukan. Cek lagi link/kodenya!' });
      return;
    }

    if (room.phase === 'FINISHED') {
      res.status(409).json({ error: 'ROOM SUDAH SELESAI', finished: true });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const deviceId = sanitizeText(body?.deviceId, 80);

    // Enforce 1 device/HP = 1 name per room!
    if (deviceId) {
      const existing = room.players.find((p) => p.deviceId === deviceId);
      if (existing) {
        res.status(409).json({
          error: `Perangkat / HP ini sudah terdaftar sebagai "${existing.name}". 1 perangkat cuma bisa 1 nama!`,
          existingPlayerId: existing.id,
          existingPlayerName: existing.name,
          room: serializeRoom(room),
        });
        return;
      }
    }

    if (room.registrationClosed || room.phase !== 'LOBBY') {
      res.status(409).json({ error: 'Yah telat! Pendaftaran room ini sudah ditutup.' });
      return;
    }

    if (room.players.length >= room.maxPlayers) {
      res.status(409).json({ error: `Room sudah penuh (maksimal ${room.maxPlayers} peserta)!` });
      return;
    }

    const desiredName = sanitizeText(body?.name, 18);
    if (!desiredName) {
      res.status(400).json({ error: 'Isi nama kamu dulu ya!' });
      return;
    }

    const finalName = makeUniqueName(room, desiredName);
    const playerId = generateId();
    const colorPick = PLAYER_COLORS[room.players.length % PLAYER_COLORS.length];

    const player: PlayerState = {
      id: playerId,
      deviceId: deviceId || undefined,
      name: finalName,
      color: colorPick.body,
      accentColor: colorPick.accent,
      isHost: false,
      connected: true,
      readyAudio: false,
      alive: true,
      chairIndex: null,
      eliminatedRound: null,
      winnerRank: null,
      joinedAt: Date.now(),
      orbitAngleOffset: room.players.length * 0.5,
    };

    room.players.push(player);
    room.lastActivityAt = Date.now();
    room.lastEventMessage = `${finalName} baru masuk ruangan!`;

    broadcast(room, {
      type: 'PLAYER_JOINED',
      player: serializePlayerPublic(player),
      room: serializeRoom(room),
    });

    res.status(201).json({
      code: room.code,
      playerId,
      player: serializePlayerPublic(player),
      room: serializeRoom(room),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Server-side keepalive ping so mobile networks far away never silently stall a WebSocket
  const aliveSockets = new WeakMap<WebSocket, boolean>();
  const wsHeartbeat = setInterval(() => {
    wss.clients.forEach((client) => {
      if (aliveSockets.get(client) === false) {
        client.terminate();
        return;
      }
      aliveSockets.set(client, false);
      try {
        client.ping();
      } catch {
        client.terminate();
      }
    });
  }, 20_000);
  wss.on('close', () => clearInterval(wsHeartbeat));

  wss.on('connection', (ws) => {
    aliveSockets.set(ws, true);
    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });
    let attachedRoomCode: string | null = null;
    let attachedPlayerId: string | null = null;

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        return;
      }

      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'PING') {
        sendTo(ws, { type: 'PONG', serverNow: Date.now() });
        return;
      }

      if (msg.type === 'JOIN_ROOM') {
        const code = normalizeRoomCode(msg.code);
        const room = rooms.get(code);
        if (!room) {
          sendTo(ws, { type: 'ERROR', message: 'Room tidak ditemukan atau sudah di-reset.' });
          return;
        }

        const player = msg.playerId
          ? room.players.find((p) => p.id === msg.playerId)
          : undefined;

        if (!player) {
          sendTo(ws, { type: 'ERROR', message: 'Sesi pemain tidak valid. Silakan masuk ulang.' });
          return;
        }

        attachedRoomCode = room.code;
        attachedPlayerId = player.id;

        const existingTimer = room.disconnectTimers.get(player.id);
        if (existingTimer) {
          clearTimeout(existingTimer);
          room.disconnectTimers.delete(player.id);
        }

        const oldSocket = room.sockets.get(player.id);
        if (oldSocket && oldSocket !== ws && oldSocket.readyState === WebSocket.OPEN) {
          try {
            oldSocket.close();
          } catch {
            // ignore
          }
        }

        room.sockets.set(player.id, ws);
        player.connected = true;
        room.lastActivityAt = Date.now();

        sendTo(ws, {
          type: 'ROOM_SYNC',
          room: serializeRoom(room),
          playerId: player.id,
        });

        broadcast(room, { type: 'PLAYER_UPDATED', room: serializeRoom(room) });
        return;
      }

      if (!attachedRoomCode || !attachedPlayerId) return;
      const room = rooms.get(attachedRoomCode);
      if (!room) return;
      const player = room.players.find((p) => p.id === attachedPlayerId);
      if (!player) return;

      if (msg.type === 'READY_AUDIO') {
        player.readyAudio = true;
        room.lastActivityAt = Date.now();
        broadcast(room, { type: 'PLAYER_UPDATED', room: serializeRoom(room) });

        if (
          (room.phase === 'WAITING_READY' || (room.phase === 'LOBBY' && room.registrationClosed)) &&
          areAllReady(room)
        ) {
          startMatch(room);
        }
        return;
      }

      if (msg.type === 'START_GAME' || msg.type === 'CLOSE_REGISTRATION') {
        if (!player.isHost) return;
        if (room.phase !== 'LOBBY' && room.phase !== 'WAITING_READY') return;
        const minPlayers = getMinPlayersToStart(room);
        if (getConnectedPlayers(room).length < minPlayers) {
          const notice = getInsufficientPlayersMessage(room);
          room.lastEventMessage = notice;
          broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
          sendTo(ws, { type: 'ERROR', message: notice });
          return;
        }
        startMatch(room, true);
        return;
      }

      if (msg.type === 'EXTEND_REGISTRATION') {
        if (!player.isHost) return;
        if (room.phase !== 'WAITING_READY' && room.phase !== 'LOBBY') return;
        const extra = Number(msg.extraMinutes);
        const mins = extra >= 1 && extra <= 30 ? Math.round(extra) : 2;
        room.registrationClosed = false;
        room.phase = 'LOBBY';
        room.regEndsAt = Date.now() + mins * 60_000;
        room.lastEventMessage = `Waktu daftar ditambah ${mins} menit!`;
        scheduleRegistrationClose(room);
        broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
        return;
      }

      if (msg.type === 'ADD_BOT') {
        if (!player.isHost) return;
        if (room.phase !== 'LOBBY' && room.phase !== 'WAITING_READY') return;
        const bot = addBotToRoom(room);
        if (!bot) {
          sendTo(ws, { type: 'ERROR', message: `Room sudah penuh (maksimal ${room.maxPlayers} peserta)!` });
          return;
        }
        broadcast(room, {
          type: 'PLAYER_JOINED',
          player: serializePlayerPublic(bot),
          room: serializeRoom(room),
        });
        return;
      }

      if (msg.type === 'CLEAR_BOTS') {
        if (!player.isHost) return;
        if (room.phase !== 'LOBBY' && room.phase !== 'WAITING_READY') return;
        room.players = room.players.filter((p) => !p.isBot);
        room.lastActivityAt = Date.now();
        room.lastEventMessage = 'Bot tes dihapus dari ruangan.';
        broadcast(room, { type: 'ROOM_UPDATED', room: serializeRoom(room) });
        return;
      }

      if (msg.type === 'TAP_CHAIR') {
        const idx = Number(msg.chairIndex);
        if (!Number.isInteger(idx)) return;

        if (!player.alive) {
          sendTo(ws, { type: 'CHAIR_REJECTED', chairIndex: idx, message: 'Kamu sudah jadi penonton!' });
          return;
        }

        if (room.phase === 'PLAYING_MUSIC' || room.phase === 'ROUND_INTRO') {
          sendTo(ws, { type: 'EARLY_TAP', chairIndex: idx, message: 'BELUM!' });
          return;
        }

        if (room.phase !== 'GRAB_CHAIRS') return;

        if (player.chairIndex !== null) {
          sendTo(ws, { type: 'CHAIR_REJECTED', chairIndex: idx, message: 'Kamu sudah duduk!' });
          return;
        }

        const chair = room.chairs[idx];
        if (!chair) return;

        if (chair.takenByPlayerId !== null) {
          sendTo(ws, { type: 'CHAIR_REJECTED', chairIndex: idx, message: 'KEAMBIL!' });
          return;
        }

        chair.takenByPlayerId = player.id;
        chair.takenByName = player.name;
        chair.takenAt = Date.now();
        player.chairIndex = idx;
        room.lastActivityAt = Date.now();

        broadcast(room, {
          type: 'CHAIR_TAKEN',
          chairIndex: idx,
          playerId: player.id,
          playerName: player.name,
          room: serializeRoom(room),
        });

        const allChairsTaken = room.chairs.every((c) => c.takenByPlayerId !== null);
        if (allChairsTaken) {
          resolveRound(room);
        }
        return;
      }

      if (msg.type === 'PLAY_AGAIN') {
        sendTo(ws, {
          type: 'ERROR',
          message: 'ROOM SUDAH SELESAI',
        });
        return;
      }
    });

    ws.on('close', () => {
      if (!attachedRoomCode || !attachedPlayerId) return;
      const room = rooms.get(attachedRoomCode);
      if (!room) return;
      if (room.sockets.get(attachedPlayerId) === ws) {
        room.sockets.delete(attachedPlayerId);
      }

      const player = room.players.find((p) => p.id === attachedPlayerId);
      if (!player) return;
      player.connected = false;
      room.lastActivityAt = Date.now();

      broadcast(room, { type: 'PLAYER_UPDATED', room: serializeRoom(room) });

      if (
        room.phase === 'ROUND_INTRO' ||
        room.phase === 'PLAYING_MUSIC' ||
        room.phase === 'GRAB_CHAIRS'
      ) {
        const timer = setTimeout(() => {
          room.disconnectTimers.delete(player.id);
          eliminateDisconnectedPlayer(room, player.id);
        }, DISCONNECT_GRACE_MS);
        room.disconnectTimers.set(player.id, timer);
      } else if (room.phase === 'WAITING_READY' && areAllReady(room)) {
        startMatch(room);
      }
    });
  });

  // Cleanup idle rooms & expired owner tokens
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      if (room.sockets.size === 0 && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
        destroyRoom(code, 'Room kadaluarsa.');
      }
    }
    for (const [token, exp] of ownerSessions.entries()) {
      if (exp < now) ownerSessions.delete(token);
    }
  }, 10 * 60_000);

  // Vite dev middleware vs static production serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`WAR KURSI GAME server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
