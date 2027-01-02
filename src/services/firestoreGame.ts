import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase.ts';
import { removeRoomSession, type SavedRoomSession } from '../utils/roomSession.ts';
import {
  PLAYER_COLORS,
  type ChairState,
  type GameMode,
  type MusicTrack,
  type OwnerDashboardData,
  type OwnerRoomSummary,
  type PlayerState,
  type PublicRoomListItem,
  type RoomPhase,
  type RoomState,
  type WinnerEntry,
  type WinnerHistoryRecord,
} from '../shared/types.ts';

export function inferGameMode(prizes: string[] | undefined): GameMode {
  if (!Array.isArray(prizes) || prizes.length === 0) return 'FRIEND';
  return prizes.every((p) => !String(p ?? '').trim()) ? 'FRIEND' : 'PRIZE';
}

const ROUND_INTRO_MS = 2200;
const GRAB_DEADLINE_MS = 5500;
const ROUND_RESULT_MS = 2400;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeId(prefix = ''): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14) + Date.now().toString(36).slice(-4);
  return prefix ? `${prefix}_${rand}` : rand;
}

function formatRoomSlug(num: number): string {
  return `warkursigame${String(num).padStart(2, '0')}`;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function sanitizeTrack(raw: MusicTrack): MusicTrack {
  const safeArt =
    typeof raw.artworkUrl === 'string' &&
    raw.artworkUrl.startsWith('https://') &&
    raw.artworkUrl.length <= 500
      ? raw.artworkUrl
      : '';
  const safePreview =
    typeof raw.previewUrl === 'string' &&
    raw.previewUrl.startsWith('https://') &&
    raw.previewUrl.length <= 500
      ? raw.previewUrl
      : '';
  return {
    trackId: sanitizeText(raw.trackId, 80) || makeId('trk'),
    trackName: sanitizeText(raw.trackName, 140) || 'Lagu',
    artistName: sanitizeText(raw.artistName, 140) || 'Artis',
    artworkUrl: safeArt,
    previewUrl: safePreview,
    durationMs:
      typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs)
        ? Math.max(0, Math.min(3600000, Math.round(raw.durationMs)))
        : 30000,
    previewDurationSec:
      typeof raw.previewDurationSec === 'number' && Number.isFinite(raw.previewDurationSec)
        ? Math.max(5, Math.min(120, raw.previewDurationSec))
        : 29.8,
  };
}

interface RoomDoc {
  code: string;
  roomName: string;
  hostId: string;
  hostName: string;
  maxPlayers: number;
  winnerCount: number;
  effectiveWinnerCount: number;
  prizes: string[];
  regDurationMin: number;
  regEndsAt: number;
  registrationClosed: boolean;
  track: MusicTrack;
  phase: RoomPhase;
  round: number;
  isWinnerZone: boolean;
  chairs: ChairState[];
  playerCount: number;
  musicStartAt: number | null;
  musicStopAt: number | null;
  trackOffsetSec: number;
  grabDeadlineAt: number | null;
  roundIntroEndsAt: number | null;
  roundResultEndsAt: number | null;
  lastEliminatedIds: string[];
  lastEliminatedNames: string[];
  lastEventMessage: string | null;
  createdAt: number;
  updatedAt: number;
}

function toRoomState(roomDoc: RoomDoc, players: PlayerState[]): RoomState {
  const sortedPlayers = [...players].sort((a, b) => a.joinedAt - b.joinedAt);
  return {
    code: roomDoc.code,
    roomName: roomDoc.roomName,
    hostId: roomDoc.hostId,
    hostName: roomDoc.hostName,
    winnerCount: roomDoc.winnerCount,
    maxPlayers: roomDoc.maxPlayers,
    gameMode: inferGameMode(roomDoc.prizes),
    prizes: roomDoc.prizes,
    regDurationMin: roomDoc.regDurationMin,
    allowEarlyClose: true,
    regEndsAt: roomDoc.regEndsAt,
    registrationClosed: roomDoc.registrationClosed,
    track: roomDoc.track,
    phase: roomDoc.phase,
    round: roomDoc.round,
    isWinnerZone: roomDoc.isWinnerZone,
    players: sortedPlayers,
    chairs: roomDoc.chairs,
    musicStartAt: roomDoc.musicStartAt,
    musicStopAt: roomDoc.musicStopAt,
    trackOffsetSec: roomDoc.trackOffsetSec,
    grabDeadlineAt: roomDoc.grabDeadlineAt,
    roundIntroEndsAt: roomDoc.roundIntroEndsAt,
    roundResultEndsAt: roomDoc.roundResultEndsAt,
    lastEliminatedIds: roomDoc.lastEliminatedIds,
    lastEliminatedNames: roomDoc.lastEliminatedNames,
    lastEventMessage: roomDoc.lastEventMessage,
    serverNow: Date.now(),
    createdAt: roomDoc.createdAt,
  };
}

function createChairs(count: number): ChairState[] {
  return Array.from({ length: Math.max(1, count) }, (_, i) => ({
    index: i,
    takenByPlayerId: null,
    takenByName: null,
    takenAt: null,
  }));
}

function makeUniqueName(existingNames: string[], desiredName: string): string {
  const base = sanitizeText(desiredName, 18) || 'Pemain';
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  let counter = 2;
  while (taken.has(`${base} ${counter}`.toLowerCase())) {
    counter++;
  }
  return `${base} ${counter}`.slice(0, 22);
}

// =========================================================================
// PUBLIC ROOM LIST (PERSISTENT UNTIL OWNER DELETES)
// =========================================================================
export function subscribePublicRooms(
  onRooms: (rooms: PublicRoomListItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'rooms'), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const items: PublicRoomListItem[] = snap.docs.map((d) => {
        const data = d.data() as RoomDoc;
        return {
          code: data.code,
          roomName: data.roomName || data.hostName,
          hostName: data.hostName,
          playerCount: data.playerCount ?? 0,
          maxPlayers: data.maxPlayers ?? 12,
          winnerCount: data.winnerCount ?? 1,
          gameMode: inferGameMode(data.prizes),
          phase: data.phase,
          registrationClosed: Boolean(data.registrationClosed),
          trackName: data.track?.trackName || '',
          artworkUrl: data.track?.artworkUrl || '',
          createdAt: data.createdAt ?? 0,
        };
      });
      onRooms(items);
    },
    (error) => {
      console.error('subscribePublicRooms error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

// =========================================================================
// CREATE ROOM (ATOMIC SEQUENTIAL LINK warkursigame01, 02, ... + SAFE FALLBACK)
// =========================================================================
async function findUnusedFallbackCode(): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const suffix = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
    const candidate = `warkursigame${suffix}`;
    try {
      const existing = await getDoc(doc(db, 'rooms', candidate));
      if (!existing.exists()) return candidate;
    } catch {
      return candidate;
    }
  }
  return `warkursigame${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 899)}`;
}

function parseSequentialRoomNumber(code: string): number | null {
  const m = code.match(/^warkursigame(\d+)$/i);
  if (!m) return null;
  const num = Number(m[1]);
  // Ignore high-digit timestamp fallback slugs so they never jump the sequential counter
  if (!Number.isInteger(num) || num < 1 || num >= 100000) return null;
  return num;
}

async function allocateNextRoomCode(opts?: { skipPrevCheck?: boolean }): Promise<string> {
  const metaRef = doc(db, 'meta', 'state');
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const result = await runTransaction(
        db,
        async (tx) => {
          const snap = await tx.get(metaRef);
          if (!snap.exists()) {
            tx.set(metaRef, { nextLinkNumber: 2 });
            return { num: 1, reusedGap: false };
          }
          const rawCurr = Number((snap.data() as { nextLinkNumber?: number }).nextLinkNumber || 1);
          const safeCurr =
            Number.isInteger(rawCurr) && rawCurr >= 1 && rawCurr < 999999 ? rawCurr : 1;
          if (rawCurr >= 999999) {
            throw new Error('META_COUNTER_FULL');
          }

          // If the immediately preceding room slot was deleted earlier (e.g. 35 deleted, counter at 36),
          // reuse that missing slot first without jumping forward to 36!
          if (!opts?.skipPrevCheck && safeCurr > 1) {
            const prevCode = formatRoomSlug(safeCurr - 1);
            const prevSnap = await tx.get(doc(db, 'rooms', prevCode));
            if (!prevSnap.exists()) {
              return { num: safeCurr - 1, reusedGap: true };
            }
          }

          tx.update(metaRef, { nextLinkNumber: safeCurr + 1 });
          return { num: safeCurr, reusedGap: false };
        },
        { maxAttempts: 4 }
      );
      const code = formatRoomSlug(result.num);
      if (result.reusedGap) {
        return code;
      }
      try {
        const existing = await getDoc(doc(db, 'rooms', code));
        if (!existing.exists()) return code;
      } catch {
        // Proceed with the allocated slug if existence check briefly fails
        return code;
      }
    } catch (err) {
      const errCode =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      console.warn(`allocateNextRoomCode attempt ${attempt + 1} failed [${errCode}]:`, err);
      // If counter is full or blocked by contention/permission, use guaranteed-unique fallback slug
      if (
        (err instanceof Error && err.message === 'META_COUNTER_FULL') ||
        errCode === 'permission-denied' ||
        attempt >= 2
      ) {
        break;
      }
      await sleep(80 * (attempt + 1) + Math.floor(Math.random() * 90));
    }
  }
  return findUnusedFallbackCode();
}

export async function createRoomInFirestore(params: {
  roomName: string;
  hostName: string;
  deviceId: string;
  maxPlayers: number;
  winnerCount: number;
  gameMode?: GameMode;
  prizes: string[];
  regDurationMin: number;
  track: MusicTrack;
}): Promise<{ room: RoomState; playerId: string }> {
  const roomName = sanitizeText(params.roomName, 28);
  const hostName = sanitizeText(params.hostName, 18);
  const gameMode: GameMode = params.gameMode === 'FRIEND' ? 'FRIEND' : 'PRIZE';
  const isFriendMode = gameMode === 'FRIEND';
  if (!roomName) throw new Error('Isi nama room dulu ya!');
  if (!hostName) throw new Error(isFriendMode ? 'Isi nama kamu dulu ya!' : 'Isi nama host (pemantau) dulu ya!');

  const maxPlayers = Math.max(2, Math.min(50, Math.round(params.maxPlayers)));
  const winnerCount = Math.max(1, Math.min(20, Math.round(params.winnerCount)));
  const regDurationMin = Math.max(1, Math.min(60, Math.round(params.regDurationMin)));
  const prizes = isFriendMode
    ? Array.from({ length: winnerCount }, () => '')
    : Array.from({ length: winnerCount }, (_, i) => {
        const p = sanitizeText(params.prizes[i], 60);
        return p || `Hadiah Juara ${i + 1}`;
      });
  const track = sanitizeTrack(params.track);
  const cleanDeviceId = params.deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || makeId('dev');

  const now = Date.now();
  const hostId = makeId(isFriendMode ? 'p' : 'host');
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const code =
      attempt === 0
        ? await allocateNextRoomCode()
        : attempt === 1
          ? await allocateNextRoomCode({ skipPrevCheck: true })
          : await findUnusedFallbackCode();

    const roomDoc: RoomDoc = {
      code,
      roomName,
      hostId,
      hostName,
      maxPlayers,
      winnerCount,
      effectiveWinnerCount: winnerCount,
      prizes,
      regDurationMin,
      regEndsAt: now + regDurationMin * 60_000,
      registrationClosed: false,
      track,
      phase: 'LOBBY',
      round: 1,
      isWinnerZone: false,
      chairs: [],
      playerCount: isFriendMode ? 1 : 0,
      musicStartAt: null,
      musicStopAt: null,
      trackOffsetSec: 0,
      grabDeadlineAt: null,
      roundIntroEndsAt: null,
      roundResultEndsAt: null,
      lastEliminatedIds: [],
      lastEliminatedNames: [],
      lastEventMessage: isFriendMode
        ? 'Room siap! Ajak teman-temanmu masuk!'
        : 'Room siap! Bagikan link ke peserta!',
      createdAt: now + attempt,
      updatedAt: now + attempt,
    };

    try {
      if (isFriendMode) {
        const colorPick = PLAYER_COLORS[0];
        const hostPlayer: PlayerState = {
          id: hostId,
          name: hostName,
          color: colorPick.body,
          accentColor: colorPick.accent,
          isHost: true,
          isBot: false,
          connected: true,
          readyAudio: false,
          alive: true,
          chairIndex: null,
          eliminatedRound: null,
          winnerRank: null,
          joinedAt: now + attempt,
          orbitAngleOffset: 0,
        };

        const batch = writeBatch(db);
        batch.set(doc(db, 'rooms', code), roomDoc);
        batch.set(doc(db, 'rooms', code, 'players', hostId), hostPlayer);
        batch.set(doc(db, 'rooms', code, 'devices', cleanDeviceId), {
          playerId: hostId,
          playerName: hostName,
          claimedAt: now + attempt,
        });
        await batch.commit();
        return { room: toRoomState(roomDoc, [hostPlayer]), playerId: hostId };
      }

      await setDoc(doc(db, 'rooms', code), roomDoc);
      // PRIZE mode: room creator is monitor-only host (NOT added to players/devices, never plays)
      return { room: toRoomState(roomDoc, []), playerId: hostId };
    } catch (err) {
      lastErr = err;
      const errCode =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      console.warn(`createRoomInFirestore attempt ${attempt + 1} failed [${errCode}]:`, err);
      const shouldRetry =
        attempt < 2 &&
        (isRetryableFirestoreError(err) ||
          errCode === 'already-exists' ||
          errCode === 'permission-denied');
      if (!shouldRetry) {
        handleFirestoreError(err, OperationType.CREATE, `rooms/${code}`);
      }
      await sleep(120 * (attempt + 1) + Math.floor(Math.random() * 100));
    }
  }

  handleFirestoreError(lastErr, OperationType.CREATE, 'rooms');
}

// =========================================================================
// PREVIEW & JOIN ROOM
// =========================================================================
export interface RoomPreviewData {
  code: string;
  roomName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  winnerCount: number;
  registrationClosed: boolean;
  phase: RoomPhase;
  track: MusicTrack;
  alreadyJoinedName: string | null;
  rejoinPlayerId: string | null;
  rejoinIsHost: boolean;
  roomCreatedAt: number;
}

export async function fetchRoomPreview(
  codeRaw: string,
  deviceId: string,
  savedSession?: SavedRoomSession | null
): Promise<RoomPreviewData> {
  const code = codeRaw.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32);
  if (!code) throw new Error('Kode room tidak valid.');

  let snap;
  try {
    snap = await getDoc(doc(db, 'rooms', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `rooms/${code}`);
  }
  if (!snap.exists()) {
    throw new Error('Room tidak ditemukan. Cek lagi link/kodenya!');
  }

  const data = snap.data() as RoomDoc;
  let alreadyJoinedName: string | null = null;
  let rejoinPlayerId: string | null = null;
  let rejoinIsHost = false;

  if (
    savedSession &&
    (savedSession.roomCreatedAt === 0 || savedSession.roomCreatedAt === data.createdAt)
  ) {
    if (savedSession.playerId === data.hostId) {
      alreadyJoinedName = data.hostName || savedSession.playerName || 'Host';
      rejoinPlayerId = data.hostId;
      rejoinIsHost = true;
    } else if (savedSession.playerId) {
      alreadyJoinedName = savedSession.playerName || null;
      rejoinPlayerId = savedSession.playerId;
    }
  }

  const cleanDeviceId = deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (!rejoinPlayerId && cleanDeviceId) {
    try {
      const claimSnap = await getDoc(doc(db, 'rooms', code, 'devices', cleanDeviceId));
      if (claimSnap.exists()) {
        const claim = claimSnap.data() as {
          playerId?: string;
          playerName?: string;
          claimedAt?: number;
        };
        if ((claim.claimedAt ?? 0) >= (data.createdAt ?? 0) && claim.playerId) {
          alreadyJoinedName = claim.playerName || null;
          rejoinPlayerId = claim.playerId;
          rejoinIsHost = claim.playerId === data.hostId;
        }
      }
    } catch {
      // ignore claim probe error
    }
  }

  return {
    code: data.code,
    roomName: data.roomName || data.hostName,
    hostName: data.hostName,
    playerCount: data.playerCount ?? 0,
    maxPlayers: data.maxPlayers ?? 12,
    winnerCount: data.winnerCount ?? 1,
    registrationClosed: Boolean(data.registrationClosed),
    phase: data.phase,
    track: data.track,
    alreadyJoinedName,
    rejoinPlayerId,
    rejoinIsHost,
    roomCreatedAt: data.createdAt ?? 0,
  };
}

/**
 * Automatically resume a host (PRIZE monitor-only or FRIEND playing) or previously
 * joined player without asking for their name or blocking on "room penuh".
 */
export async function tryResumeRoomSession(
  codeRaw: string,
  savedSession: SavedRoomSession | null,
  deviceId: string
): Promise<{
  room: RoomState;
  playerId: string;
  isHost: boolean;
  playerName: string;
} | null> {
  const code = codeRaw.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32);
  if (!code) return null;

  let roomSnap;
  try {
    roomSnap = await getDoc(doc(db, 'rooms', code));
  } catch {
    return null;
  }
  if (!roomSnap.exists()) {
    if (savedSession) removeRoomSession(code);
    return null;
  }

  const roomDoc = roomSnap.data() as RoomDoc;

  // Guard against recycled room slugs (old deleted room vs new room on same code)
  const validSaved =
    savedSession &&
    (savedSession.roomCreatedAt === 0 || savedSession.roomCreatedAt === roomDoc.createdAt)
      ? savedSession
      : null;

  if (savedSession && !validSaved) {
    removeRoomSession(code);
  }

  // Fast path: returning Host (works even if room is FULL, PLAYING, or PRIZE monitor-only!)
  if (validSaved && validSaved.playerId === roomDoc.hostId) {
    try {
      const playersSnap = await getDocs(
        query(collection(db, 'rooms', code, 'players'), limit(60))
      );
      const players = playersSnap.docs.map((d) => d.data() as PlayerState);
      return {
        room: toRoomState(roomDoc, players),
        playerId: roomDoc.hostId,
        isHost: true,
        playerName: roomDoc.hostName || validSaved.playerName || 'Host',
      };
    } catch {
      return null;
    }
  }

  // Check candidate playerId from saved session or Firestore device claim
  let candidateId = validSaved?.playerId || '';
  let candidateName = validSaved?.playerName || '';
  const cleanDeviceId = deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);

  if (!candidateId && cleanDeviceId) {
    try {
      const claimSnap = await getDoc(doc(db, 'rooms', code, 'devices', cleanDeviceId));
      if (claimSnap.exists()) {
        const claim = claimSnap.data() as {
          playerId?: string;
          playerName?: string;
          claimedAt?: number;
        };
        if ((claim.claimedAt ?? 0) >= (roomDoc.createdAt ?? 0) && claim.playerId) {
          candidateId = claim.playerId;
          candidateName = claim.playerName || '';
        }
      }
    } catch {
      return null;
    }
  }

  if (!candidateId) return null;

  try {
    const playersSnap = await getDocs(
      query(collection(db, 'rooms', code, 'players'), limit(60))
    );
    const players = playersSnap.docs.map((d) => d.data() as PlayerState);
    if (candidateId === roomDoc.hostId) {
      return {
        room: toRoomState(roomDoc, players),
        playerId: roomDoc.hostId,
        isHost: true,
        playerName: roomDoc.hostName || candidateName || 'Host',
      };
    }
    const matched = players.find((p) => p.id === candidateId);
    if (!matched) {
      if (validSaved) removeRoomSession(code);
      return null;
    }
    return {
      room: toRoomState(roomDoc, players),
      playerId: matched.id,
      isHost: Boolean(matched.isHost || matched.id === roomDoc.hostId),
      playerName: matched.name || candidateName,
    };
  } catch {
    return null;
  }
}

export class JoinRoomError extends Error {
  finished?: boolean;
  existingSession?: { room: RoomState; playerId: string; playerName: string };
  constructor(
    message: string,
    opts?: {
      finished?: boolean;
      existingSession?: { room: RoomState; playerId: string; playerName: string };
    }
  ) {
    super(message);
    this.finished = opts?.finished;
    this.existingSession = opts?.existingSession;
  }
}

export async function joinRoomInFirestore(params: {
  code: string;
  name: string;
  deviceId: string;
}): Promise<{ room: RoomState; playerId: string }> {
  const code = params.code.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32);
  const desiredName = sanitizeText(params.name, 18);
  const cleanDeviceId = params.deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || makeId('dev');

  if (!code) throw new JoinRoomError('Masukkan link atau kode room dulu!');
  if (!desiredName) throw new JoinRoomError('Isi nama kamu dulu ya!');

  const roomRef = doc(db, 'rooms', code);
  const roomSnap = await getDoc(roomRef).catch((err) =>
    handleFirestoreError(err, OperationType.GET, `rooms/${code}`)
  );
  if (!roomSnap.exists()) {
    throw new JoinRoomError('Room tidak ditemukan. Cek lagi link/kodenya!');
  }

  const roomDoc = roomSnap.data() as RoomDoc;
  if (roomDoc.phase === 'FINISHED') {
    throw new JoinRoomError('ROOM SUDAH SELESAI', { finished: true });
  }

  const playersSnap = await getDocs(
    query(collection(db, 'rooms', code, 'players'), limit(60))
  ).catch((err) => handleFirestoreError(err, OperationType.LIST, `rooms/${code}/players`));
  const existingPlayers = playersSnap.docs.map((d) => d.data() as PlayerState);

  // Enforce 1 device = 1 name per room
  const deviceRef = doc(db, 'rooms', code, 'devices', cleanDeviceId);
  const deviceSnap = await getDoc(deviceRef).catch(() => null);
  if (deviceSnap && deviceSnap.exists()) {
    const claim = deviceSnap.data() as { playerId: string; playerName: string; claimedAt?: number };
    if ((claim.claimedAt ?? 0) >= (roomDoc.createdAt ?? 0)) {
      throw new JoinRoomError(
        `Perangkat / HP ini sudah terdaftar sebagai "${claim.playerName}". 1 perangkat cuma bisa 1 nama!`,
        {
          existingSession: {
            room: toRoomState(roomDoc, existingPlayers),
            playerId: claim.playerId,
            playerName: claim.playerName,
          },
        }
      );
    }
  }

  if (roomDoc.registrationClosed || roomDoc.phase !== 'LOBBY') {
    throw new JoinRoomError('Yah telat! Pendaftaran room ini sudah ditutup.');
  }
  if (existingPlayers.length >= roomDoc.maxPlayers) {
    throw new JoinRoomError(`Room sudah penuh (maksimal ${roomDoc.maxPlayers} peserta)!`);
  }

  const playerId = makeId('p');
  const playerRef = doc(db, 'rooms', code, 'players', playerId);

  let committedRoomDoc: RoomDoc = roomDoc;
  let committedPlayer: PlayerState | null = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const txResult = await runTransaction(db, async (tx) => {
        const latestRoomSnap = await tx.get(roomRef);
        if (!latestRoomSnap.exists()) {
          throw new JoinRoomError('Room tidak ditemukan. Cek lagi link/kodenya!');
        }
        const latestRoom = latestRoomSnap.data() as RoomDoc;
        if (latestRoom.phase === 'FINISHED') {
          throw new JoinRoomError('ROOM SUDAH SELESAI', { finished: true });
        }

        // Enforce 1 device = 1 name per room atomically
        const latestDeviceSnap = await tx.get(deviceRef);
        if (latestDeviceSnap.exists()) {
          const claim = latestDeviceSnap.data() as {
            playerId: string;
            playerName: string;
            claimedAt?: number;
          };
          if ((claim.claimedAt ?? 0) >= (latestRoom.createdAt ?? 0)) {
            throw new JoinRoomError(
              `Perangkat / HP ini sudah terdaftar sebagai "${claim.playerName}". 1 perangkat cuma bisa 1 nama!`,
              {
                existingSession: {
                  room: toRoomState(latestRoom, existingPlayers),
                  playerId: claim.playerId,
                  playerName: claim.playerName,
                },
              }
            );
          }
        }

        if (latestRoom.registrationClosed || latestRoom.phase !== 'LOBBY') {
          throw new JoinRoomError('Yah telat! Pendaftaran room ini sudah ditutup.');
        }

        const currentCount = Math.max(0, latestRoom.playerCount ?? 0);
        const cap = Math.min(50, Math.max(2, latestRoom.maxPlayers ?? 12));
        if (currentCount >= cap) {
          throw new JoinRoomError(`Room sudah penuh (maksimal ${latestRoom.maxPlayers} peserta)!`);
        }

        const finalName = makeUniqueName(
          existingPlayers.map((p) => p.name),
          desiredName
        );
        const colorPick = PLAYER_COLORS[currentCount % PLAYER_COLORS.length];
        const now = Date.now();
        const newPlayer: PlayerState = {
          id: playerId,
          name: finalName,
          color: colorPick.body,
          accentColor: colorPick.accent,
          isHost: false,
          isBot: false,
          connected: true,
          readyAudio: false,
          alive: true,
          chairIndex: null,
          eliminatedRound: null,
          winnerRank: null,
          joinedAt: now,
          orbitAngleOffset: currentCount * 0.5,
        };

        tx.set(playerRef, newPlayer);
        tx.set(deviceRef, {
          playerId,
          playerName: finalName,
          claimedAt: now,
        });
        tx.update(roomRef, {
          playerCount: currentCount + 1,
          lastEventMessage: `${finalName} baru masuk ruangan!`,
          updatedAt: now,
        });

        return {
          roomDoc: {
            ...latestRoom,
            playerCount: currentCount + 1,
            lastEventMessage: `${finalName} baru masuk ruangan!`,
            updatedAt: now,
          } as RoomDoc,
          newPlayer,
        };
      });

      committedRoomDoc = txResult.roomDoc;
      committedPlayer = txResult.newPlayer;
      break;
    } catch (err) {
      if (err instanceof JoinRoomError) throw err;
      if (attempt < 3 && isRetryableFirestoreError(err)) {
        await sleep(90 * (attempt + 1) + Math.floor(Math.random() * 100));
        continue;
      }
      handleFirestoreError(err, OperationType.WRITE, `rooms/${code}/players/${playerId}`);
    }
  }

  if (!committedPlayer) {
    throw new JoinRoomError('Server sedang ramai. Coba masuk sekali lagi ya!');
  }

  const mergedPlayers = [...existingPlayers.filter((p) => p.id !== committedPlayer.id), committedPlayer];
  return { room: toRoomState(committedRoomDoc, mergedPlayers), playerId };
}

// =========================================================================
// REAL-TIME ROOM SUBSCRIPTION (BOTH ROOM DOC & PLAYERS SUBCOLLECTION)
// =========================================================================
export function subscribeRoom(
  code: string,
  onRoomUpdate: (room: RoomState | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  let latestRoomDoc: RoomDoc | null = null;
  let latestPlayers: PlayerState[] = [];
  let hasRoom = false;
  let hasPlayers = false;
  let emitScheduled = false;
  let cancelled = false;

  const flushEmit = () => {
    emitScheduled = false;
    if (cancelled || !hasRoom) return;
    if (!latestRoomDoc) {
      onRoomUpdate(null);
      return;
    }
    if (!hasPlayers) return;
    onRoomUpdate(toRoomState(latestRoomDoc, latestPlayers));
  };

  // Coalesce paired room + players snapshots from the same transaction into a single React render
  const scheduleEmit = () => {
    if (emitScheduled) return;
    emitScheduled = true;
    queueMicrotask(flushEmit);
  };

  const unsubRoom = onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      hasRoom = true;
      latestRoomDoc = snap.exists() ? (snap.data() as RoomDoc) : null;
      scheduleEmit();
    },
    (error) => {
      console.error('subscribeRoom doc error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );

  const unsubPlayers = onSnapshot(
    query(collection(db, 'rooms', code, 'players'), limit(60)),
    (snap) => {
      hasPlayers = true;
      latestPlayers = snap.docs.map((d) => d.data() as PlayerState);
      scheduleEmit();
    },
    (error) => {
      console.error('subscribeRoom players error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );

  return () => {
    cancelled = true;
    unsubRoom();
    unsubPlayers();
  };
}

// =========================================================================
// PLAYER ACTIONS
// =========================================================================
export async function markPlayerReadyAudio(code: string, playerId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', code, 'players', playerId), {
      readyAudio: true,
      connected: true,
    });
  } catch (err) {
    // Ignore if room already finished
    console.warn('markPlayerReadyAudio skipped:', err);
  }
}


export type TapChairResult =
  | { status: 'TAKEN'; chairIndex: number; allTaken?: boolean }
  | { status: 'EARLY'; message: string }
  | { status: 'TAKEN_BY_OTHER'; message: string }
  | { status: 'REJECTED'; message: string }
  | { status: 'ERROR'; message: string };

function isRetryableFirestoreError(err: unknown): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  return (
    code === 'aborted' ||
    code === 'failed-precondition' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'internal' ||
    code.includes('aborted') ||
    code.includes('unavailable')
  );
}

export async function tapChairTransaction(
  code: string,
  playerId: string,
  playerName: string,
  chairIndex: number
): Promise<TapChairResult> {
  const roomRef = doc(db, 'rooms', code);
  const playerRef = doc(db, 'rooms', code, 'players', playerId);

  const MAX_OUTER_ATTEMPTS = 4;
  for (let attempt = 0; attempt < MAX_OUTER_ATTEMPTS; attempt++) {
    try {
      return await runTransaction(
        db,
        async (tx) => {
          const [roomSnap, playerSnap] = await Promise.all([tx.get(roomRef), tx.get(playerRef)]);
          if (!roomSnap.exists() || !playerSnap.exists()) {
            return { status: 'REJECTED', message: 'Room tidak ditemukan.' } as TapChairResult;
          }

          const roomDoc = roomSnap.data() as RoomDoc;
          const player = playerSnap.data() as PlayerState;

          if (!player.alive) {
            return { status: 'REJECTED', message: 'Kamu sudah jadi penonton!' } as TapChairResult;
          }
          if (roomDoc.phase === 'PLAYING_MUSIC' || roomDoc.phase === 'ROUND_INTRO') {
            return { status: 'EARLY', message: 'BELUM!' } as TapChairResult;
          }
          if (roomDoc.phase !== 'GRAB_CHAIRS') {
            return { status: 'REJECTED', message: 'Belum waktunya rebutan!' } as TapChairResult;
          }

          // Idempotent: if player already owns ANY chair (on player doc or room doc), keep them seated!
          if (player.chairIndex !== null) {
            const allTaken = roomDoc.chairs.every((c) => c.takenByPlayerId !== null);
            return { status: 'TAKEN', chairIndex: player.chairIndex, allTaken } as TapChairResult;
          }
          const alreadyOwnedChair = roomDoc.chairs.find((c) => c.takenByPlayerId === playerId);
          if (alreadyOwnedChair) {
            tx.update(playerRef, { chairIndex: alreadyOwnedChair.index });
            const allTaken = roomDoc.chairs.every((c) => c.takenByPlayerId !== null);
            return {
              status: 'TAKEN',
              chairIndex: alreadyOwnedChair.index,
              allTaken,
            } as TapChairResult;
          }

          const chair = roomDoc.chairs.find((c) => c.index === chairIndex);
          if (!chair) {
            return { status: 'REJECTED', message: 'Kursi tidak valid.' } as TapChairResult;
          }
          if (chair.takenByPlayerId !== null) {
            return { status: 'TAKEN_BY_OTHER', message: 'KEAMBIL!' } as TapChairResult;
          }

          const nextChairs = roomDoc.chairs.map((c) =>
            c.index === chairIndex
              ? {
                  ...c,
                  takenByPlayerId: playerId,
                  takenByName: playerName,
                  takenAt: Date.now(),
                }
              : c
          );

          tx.update(roomRef, {
            chairs: nextChairs,
            updatedAt: Date.now(),
          });
          tx.update(playerRef, {
            chairIndex: chair.index,
          });

          const allTaken = nextChairs.every((c) => c.takenByPlayerId !== null);
          return { status: 'TAKEN', chairIndex: chair.index, allTaken } as TapChairResult;
        },
        { maxAttempts: 10 }
      );
    } catch (err) {
      const codeStr =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      const msgStr = err instanceof Error ? err.message : String(err);
      console.warn(`tapChairTransaction attempt ${attempt + 1} error [${codeStr}]:`, msgStr);

      if (attempt < MAX_OUTER_ATTEMPTS - 1 && isRetryableFirestoreError(err)) {
        const jitterMs = 40 + Math.floor(Math.random() * 85);
        await new Promise((resolve) => setTimeout(resolve, jitterMs));
        continue;
      }

      // Final verification read: never falsely fail/stand up if the seat actually committed!
      try {
        const [roomSnap, playerSnap] = await Promise.all([getDoc(roomRef), getDoc(playerRef)]);
        if (roomSnap.exists() && playerSnap.exists()) {
          const roomDoc = roomSnap.data() as RoomDoc;
          const player = playerSnap.data() as PlayerState;
          const owned = roomDoc.chairs.find((c) => c.takenByPlayerId === playerId);
          if (player.chairIndex !== null || owned) {
            return {
              status: 'TAKEN',
              chairIndex: player.chairIndex ?? owned!.index,
              allTaken: roomDoc.chairs.every((c) => c.takenByPlayerId !== null),
            };
          }
          const targetChair = roomDoc.chairs.find((c) => c.index === chairIndex);
          if (targetChair && targetChair.takenByPlayerId !== null && targetChair.takenByPlayerId !== playerId) {
            return { status: 'TAKEN_BY_OTHER', message: 'KEAMBIL!' };
          }
        }
      } catch {
        // ignore verification read failure
      }

      return { status: 'ERROR', message: 'Koneksi sibuk, tap lagi!' };
    }
  }

  return { status: 'ERROR', message: 'Koneksi sibuk, tap lagi!' };
}

// =========================================================================
// HOST-AUTHORITATIVE GAME ENGINE (RUNS LIVE ON HOST CLIENT)
// =========================================================================
export function getMinPlayersToStart(winnerCount: number): number {
  return Math.max(2, winnerCount + 1);
}

export async function hostStartMatch(
  code: string,
  forceAllConnected = true
): Promise<{ started: boolean; message?: string }> {
  const roomRef = doc(db, 'rooms', code);

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const [roomSnap, playersSnap] = await Promise.all([
        getDoc(roomRef),
        getDocs(query(collection(db, 'rooms', code, 'players'), limit(60))),
      ]);
      if (!roomSnap.exists()) return { started: false };
      const roomDoc = roomSnap.data() as RoomDoc;
      if (roomDoc.phase !== 'LOBBY' && roomDoc.phase !== 'WAITING_READY') {
        return { started: false };
      }

      const players = playersSnap.docs.map((d) => d.data() as PlayerState);
      const minPlayers = getMinPlayersToStart(roomDoc.winnerCount);
      const participants = forceAllConnected
        ? players.filter((p) => p.connected)
        : players.filter((p) => p.connected && p.readyAudio);

      if (participants.length < minPlayers) {
        const msg = `Pemain kurang, butuh minimal ${minPlayers} pemain untuk ${roomDoc.winnerCount} pemenang`;
        await updateDoc(roomRef, {
          registrationClosed: false,
          phase: 'LOBBY',
          lastEventMessage: msg,
          updatedAt: Date.now(),
        });
        return { started: false, message: msg };
      }

      const now = Date.now();
      const effectiveWinnerCount = Math.min(roomDoc.winnerCount, participants.length);
      const chairCount = Math.max(1, participants.length - 1);
      const isWinnerZone = participants.length <= effectiveWinnerCount;

      const batch = writeBatch(db);
      for (const p of players) {
        const isIn = forceAllConnected ? p.connected : p.connected && p.readyAudio;
        batch.update(doc(db, 'rooms', code, 'players', p.id), {
          alive: isIn,
          readyAudio: isIn && forceAllConnected ? true : p.readyAudio,
          chairIndex: null,
          eliminatedRound: null,
          winnerRank: null,
        });
      }
      batch.update(roomRef, {
        registrationClosed: true,
        effectiveWinnerCount,
        round: 1,
        trackOffsetSec: 0,
        isWinnerZone,
        chairs: createChairs(chairCount),
        phase: 'ROUND_INTRO',
        musicStartAt: null,
        musicStopAt: null,
        grabDeadlineAt: null,
        roundIntroEndsAt: now + ROUND_INTRO_MS,
        roundResultEndsAt: null,
        lastEliminatedIds: [],
        lastEliminatedNames: [],
        lastEventMessage: isWinnerZone ? 'RONDE PENENTUAN JUARA!' : `RONDE 1 · ${chairCount} KURSI`,
        updatedAt: now,
      });
      await batch.commit();
      return { started: true };
    } catch (err) {
      if (attempt < 2 && isRetryableFirestoreError(err)) {
        await sleep(160 * (attempt + 1) + Math.floor(Math.random() * 120));
        continue;
      }
      throw err;
    }
  }
  return { started: false, message: 'Server sedang sibuk. Coba pencet START lagi ya!' };
}

export async function hostStartMusicPhase(code: string): Promise<void> {
  const roomRef = doc(db, 'rooms', code);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) return;
  const roomDoc = snap.data() as RoomDoc;
  if (roomDoc.phase !== 'ROUND_INTRO') return;

  const playDurationMs = Math.floor(4000 + Math.random() * 6000);
  const now = Date.now();
  await updateDoc(roomRef, {
    phase: 'PLAYING_MUSIC',
    musicStartAt: now,
    musicStopAt: now + playDurationMs,
    roundIntroEndsAt: null,
    grabDeadlineAt: null,
    lastEventMessage: 'Musik jalan! Jangan tap dulu...',
    updatedAt: now,
  });
}

export async function hostStopMusicAndStartGrab(code: string): Promise<void> {
  const roomRef = doc(db, 'rooms', code);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) return;
  const roomDoc = snap.data() as RoomDoc;
  if (roomDoc.phase !== 'PLAYING_MUSIC') return;

  const now = Date.now();
  const durationSec = roomDoc.musicStartAt ? Math.max(0, (now - roomDoc.musicStartAt) / 1000) : 0;
  const previewLen = Math.max(5, roomDoc.track.previewDurationSec || 29.8);
  const nextOffset = (roomDoc.trackOffsetSec + durationSec) % previewLen;

  await updateDoc(roomRef, {
    phase: 'GRAB_CHAIRS',
    trackOffsetSec: nextOffset,
    grabDeadlineAt: now + GRAB_DEADLINE_MS,
    lastEventMessage: 'REBUTAN! PILIH KURSIMU SECEPATNYA!',
    updatedAt: now,
  });
}


export async function hostResolveRound(code: string): Promise<void> {
  const roomRef = doc(db, 'rooms', code);
  const [roomSnap, playersSnap] = await Promise.all([
    getDoc(roomRef),
    getDocs(query(collection(db, 'rooms', code, 'players'), limit(60))),
  ]);
  if (!roomSnap.exists()) return;
  const roomDoc = roomSnap.data() as RoomDoc;
  if (roomDoc.phase !== 'GRAB_CHAIRS') return;

  const players = playersSnap.docs.map((d) => d.data() as PlayerState);
  const aliveBefore = players.filter((p) => p.alive);
  const takenIds = new Set(
    roomDoc.chairs.map((c) => c.takenByPlayerId).filter((id): id is string => Boolean(id))
  );
  const withoutChair = aliveBefore
    .filter((p) => !takenIds.has(p.id) && p.chairIndex === null)
    .sort((a, b) => a.joinedAt - b.joinedAt);

  const eliminatedIds: string[] = [];
  const eliminatedNames: string[] = [];
  const now = Date.now();
  const batch = writeBatch(db);

  let firstRankAssigned: number | null = null;
  if (withoutChair.length > 0) {
    let currentRankSlot = aliveBefore.length;
    for (const p of withoutChair) {
      let assignedRank: number | null = p.winnerRank;
      if (currentRankSlot <= roomDoc.effectiveWinnerCount) {
        assignedRank = currentRankSlot;
        if (firstRankAssigned === null) firstRankAssigned = assignedRank;
      }
      currentRankSlot--;
      batch.update(doc(db, 'rooms', code, 'players', p.id), {
        alive: false,
        eliminatedRound: roomDoc.round,
        winnerRank: assignedRank,
      });
      eliminatedIds.push(p.id);
      eliminatedNames.push(p.name);
    }
  }

  let message = 'Ronde selesai!';
  if (eliminatedNames.length > 0) {
    if (firstRankAssigned !== null) {
      message =
        eliminatedNames.length === 1
          ? `${eliminatedNames[0]} masuk podium JUARA ${firstRankAssigned}!`
          : `${eliminatedNames.join(', ')} masuk zona juara!`;
    } else {
      message =
        eliminatedNames.length === 1
          ? `${eliminatedNames[0]} GUGUR!`
          : `${eliminatedNames.join(', ')} GUGUR!`;
    }
  }

  batch.update(roomRef, {
    phase: 'ROUND_RESULT',
    grabDeadlineAt: null,
    roundResultEndsAt: now + ROUND_RESULT_MS,
    lastEliminatedIds: eliminatedIds,
    lastEliminatedNames: eliminatedNames,
    lastEventMessage: message,
    updatedAt: now,
  });
  await batch.commit();
}

export async function hostAdvanceOrFinish(code: string): Promise<void> {
  const roomRef = doc(db, 'rooms', code);
  const [roomSnap, playersSnap] = await Promise.all([
    getDoc(roomRef),
    getDocs(query(collection(db, 'rooms', code, 'players'), limit(60))),
  ]);
  if (!roomSnap.exists()) return;
  const roomDoc = roomSnap.data() as RoomDoc;
  if (roomDoc.phase !== 'ROUND_RESULT') return;

  const players = playersSnap.docs.map((d) => d.data() as PlayerState);
  const remaining = players.filter((p) => p.alive);
  const now = Date.now();

  if (remaining.length <= 1) {
    // Finish match atomically & GUARANTEE every rank 1..winnerCount is uniquely filled!
    const targetWinners = Math.min(roomDoc.winnerCount, players.length);
    const usedRanks = new Set<number>();
    const rankMap = new Map<string, number | null>();

    for (const p of players) {
      if (p.winnerRank !== null && p.winnerRank >= 1 && p.winnerRank <= targetWinners && !usedRanks.has(p.winnerRank)) {
        usedRanks.add(p.winnerRank);
        rankMap.set(p.id, p.winnerRank);
      } else {
        rankMap.set(p.id, null);
      }
    }

    for (const p of remaining) {
      if (rankMap.get(p.id) !== null) continue;
      for (let rank = 1; rank <= targetWinners; rank++) {
        if (!usedRanks.has(rank)) {
          usedRanks.add(rank);
          rankMap.set(p.id, rank);
          break;
        }
      }
    }

    const missingRanks: number[] = [];
    for (let rank = 1; rank <= targetWinners; rank++) {
      if (!usedRanks.has(rank)) missingRanks.push(rank);
    }
    if (missingRanks.length > 0) {
      const unrankedEliminated = players
        .filter((p) => rankMap.get(p.id) === null)
        .sort((a, b) => (b.eliminatedRound ?? 0) - (a.eliminatedRound ?? 0));
      for (let i = 0; i < missingRanks.length && i < unrankedEliminated.length; i++) {
        rankMap.set(unrankedEliminated[i].id, missingRanks[i]);
        usedRanks.add(missingRanks[i]);
      }
    }

    const batch = writeBatch(db);
    const winnerEntries: WinnerEntry[] = [];
    for (const p of players) {
      const finalRank = rankMap.get(p.id) ?? null;
      if (finalRank !== p.winnerRank) {
        batch.update(doc(db, 'rooms', code, 'players', p.id), {
          winnerRank: finalRank,
        });
      }
      if (finalRank !== null && finalRank >= 1 && finalRank <= roomDoc.winnerCount) {
        const isFriendMode = inferGameMode(roomDoc.prizes) === 'FRIEND';
        winnerEntries.push({
          rank: finalRank,
          playerId: p.id,
          name: p.name,
          color: p.color,
          prize: isFriendMode ? '' : (roomDoc.prizes[finalRank - 1] || `Hadiah Juara ${finalRank}`),
        });
      }
    }
    winnerEntries.sort((a, b) => a.rank - b.rank);

    batch.update(roomRef, {
      phase: 'FINISHED',
      registrationClosed: true,
      musicStartAt: null,
      musicStopAt: null,
      grabDeadlineAt: null,
      roundIntroEndsAt: null,
      roundResultEndsAt: null,
      lastEventMessage: 'ROOM SELESAI',
      updatedAt: now,
    });

    if (winnerEntries.length > 0) {
      const histId = makeId('win');
      const histDoc: WinnerHistoryRecord = {
        id: histId,
        roomCode: roomDoc.code,
        finishedAt: now,
        trackName: roomDoc.track.trackName,
        winners: winnerEntries,
      };
      batch.set(doc(db, 'winnerHistory', histId), histDoc);
    }

    await batch.commit();
    return;
  }

  // Otherwise start next round!
  const nextRound = roomDoc.round + 1;
  const chairCount = Math.max(1, remaining.length - 1);
  const isWinnerZone = remaining.length <= roomDoc.effectiveWinnerCount;

  const batch = writeBatch(db);
  for (const p of players) {
    if (p.chairIndex !== null) {
      batch.update(doc(db, 'rooms', code, 'players', p.id), {
        chairIndex: null,
      });
    }
  }
  batch.update(roomRef, {
    round: nextRound,
    isWinnerZone,
    chairs: createChairs(chairCount),
    phase: 'ROUND_INTRO',
    musicStartAt: null,
    musicStopAt: null,
    grabDeadlineAt: null,
    roundIntroEndsAt: now + ROUND_INTRO_MS,
    roundResultEndsAt: null,
    lastEventMessage: isWinnerZone ? 'RONDE PENENTUAN JUARA!' : `RONDE ${nextRound} · ${chairCount} KURSI`,
    updatedAt: now,
  });
  await batch.commit();
}

// =========================================================================
// OWNER PANEL ACTIONS (VERIFIED BY SALTED SHA-256 PROOF + FIRESTORE RULES)
// =========================================================================
export async function deriveOwnerProof(passcode: string): Promise<string> {
  const bytes = new TextEncoder().encode(`warkursi-owner-v1:${passcode}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyOwnerPasscode(passcode: string): Promise<string> {
  const trimmed = passcode.trim();
  if (!trimmed) {
    throw new Error('Masukkan sandi owner dulu!');
  }
  const proof = await deriveOwnerProof(trimmed);
  try {
    await setDoc(doc(db, 'meta', 'ownerUnlock'), {
      proof,
      at: serverTimestamp(),
    });
    return proof;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    console.error('verifyOwnerPasscode error:', code, msg);
    if (code === 'permission-denied' || msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
      throw new Error('Sandi owner salah!');
    }
    throw new Error('Gagal memverifikasi sandi owner. Coba lagi!');
  }
}

export async function fetchOwnerDashboardFromFirestore(): Promise<OwnerDashboardData> {
  try {
    const [metaSnap, roomsSnap, histSnap] = await Promise.all([
      getDoc(doc(db, 'meta', 'state')),
      getDocs(query(collection(db, 'rooms'), orderBy('createdAt', 'desc'), limit(50))),
      getDocs(query(collection(db, 'winnerHistory'), orderBy('finishedAt', 'desc'), limit(50))),
    ]);

    const storedNextLinkNumber = metaSnap.exists()
      ? Number((metaSnap.data() as { nextLinkNumber?: number }).nextLinkNumber || 1)
      : 1;
    let nextLinkNumber =
      Number.isInteger(storedNextLinkNumber) && storedNextLinkNumber >= 1
        ? storedNextLinkNumber
        : 1;

    // Preview matches actual allocation: if the immediately preceding slot was deleted earlier, show it!
    if (nextLinkNumber > 1 && roomsSnap.size < 50) {
      const existingNums = new Set(
        roomsSnap.docs
          .map((d) => parseSequentialRoomNumber(d.id))
          .filter((n): n is number => n !== null)
      );
      if (!existingNums.has(nextLinkNumber - 1)) {
        nextLinkNumber = nextLinkNumber - 1;
      }
    }

    const rooms: OwnerRoomSummary[] = roomsSnap.docs.map((d) => {
      const r = d.data() as RoomDoc;
      return {
        code: r.code,
        roomName: r.roomName || r.hostName,
        hostName: r.hostName,
        phase: r.phase,
        playerCount: r.playerCount ?? 0,
        connectedCount: r.playerCount ?? 0,
        winnerCount: r.winnerCount ?? 1,
        allowEarlyClose: true,
        registrationClosed: Boolean(r.registrationClosed),
        createdAt: r.createdAt ?? 0,
      };
    });

    const winnerHistory: WinnerHistoryRecord[] = histSnap.docs.map(
      (d) => d.data() as WinnerHistoryRecord
    );

    return {
      nextLinkNumber,
      nextLinkPreview: formatRoomSlug(nextLinkNumber),
      rooms,
      winnerHistory,
      ownerPasswordSource: 'env',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'rooms');
  }
}

export async function ownerDeleteRoom(code: string, ownerProof: string): Promise<void> {
  try {
    const [playersSnap, metaSnap, allRoomsSnap] = await Promise.all([
      getDocs(query(collection(db, 'rooms', code, 'players'), limit(60))),
      getDoc(doc(db, 'meta', 'state')),
      getDocs(query(collection(db, 'rooms'), limit(50))),
    ]);

    const batch = writeBatch(db);
    batch.set(doc(db, 'meta', 'ownerUnlock'), {
      proof: ownerProof,
      at: serverTimestamp(),
    });
    for (const p of playersSnap.docs) batch.delete(p.ref);
    batch.delete(doc(db, 'rooms', code));

    // Rewind sequential room link counter so the next room continues right after the previous room
    // (e.g. room 34 exists, room 35 deleted -> nextLinkNumber becomes 35 instead of jumping to 36).
    if (metaSnap.exists()) {
      const currNext = Number((metaSnap.data() as { nextLinkNumber?: number }).nextLinkNumber || 1);
      const deletedNum = parseSequentialRoomNumber(code);
      if (allRoomsSnap.size < 50) {
        let maxRemaining = 0;
        for (const d of allRoomsSnap.docs) {
          if (d.id === code) continue;
          const num = parseSequentialRoomNumber(d.id);
          if (num !== null && num > maxRemaining) {
            maxRemaining = num;
          }
        }
        const targetNext = Math.max(1, maxRemaining + 1);
        if (targetNext !== currNext) {
          batch.set(doc(db, 'meta', 'state'), { nextLinkNumber: targetNext });
        }
      } else if (deletedNum !== null && deletedNum === currNext - 1) {
        batch.set(doc(db, 'meta', 'state'), { nextLinkNumber: Math.max(1, deletedNum) });
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `rooms/${code}`);
  }
}

export async function ownerResetAllRooms(ownerProof: string): Promise<number> {
  const snap = await getDocs(query(collection(db, 'rooms'), limit(50)));
  for (const d of snap.docs) {
    await ownerDeleteRoom(d.id, ownerProof);
  }
  const remainingSnap = await getDocs(query(collection(db, 'rooms'), limit(1)));
  if (remainingSnap.empty) {
    await ownerResetLinks(ownerProof);
  }
  return snap.size;
}

export async function ownerResetWinners(ownerProof: string): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'winnerHistory'), limit(50)));
    if (snap.empty) return;
    const batch = writeBatch(db);
    batch.set(doc(db, 'meta', 'ownerUnlock'), {
      proof: ownerProof,
      at: serverTimestamp(),
    });
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'winnerHistory');
  }
}

export async function ownerResetLinks(ownerProof: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'meta', 'ownerUnlock'), {
      proof: ownerProof,
      at: serverTimestamp(),
    });
    batch.set(doc(db, 'meta', 'state'), { nextLinkNumber: 1 });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'meta/state');
  }
}
