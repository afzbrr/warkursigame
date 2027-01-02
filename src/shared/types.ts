export type GameMode = 'PRIZE' | 'FRIEND';

export type RoomPhase =
  | 'LOBBY'
  | 'WAITING_READY'
  | 'ROUND_INTRO'
  | 'PLAYING_MUSIC'
  | 'GRAB_CHAIRS'
  | 'ROUND_RESULT'
  | 'FINISHED';

export interface MusicTrack {
  trackId: string;
  trackName: string;
  artistName: string;
  artworkUrl: string;
  previewUrl: string;
  durationMs: number;
  previewDurationSec: number;
}

export interface PlayerState {
  id: string;
  deviceId?: string;
  name: string;
  color: string;
  accentColor: string;
  isHost: boolean;
  isBot?: boolean;
  connected: boolean;
  readyAudio: boolean;
  alive: boolean;
  chairIndex: number | null;
  eliminatedRound: number | null;
  winnerRank: number | null; // 1 = juara 1, 2 = juara 2, etc.
  joinedAt: number;
  orbitAngleOffset: number;
}

export interface ChairState {
  index: number;
  takenByPlayerId: string | null;
  takenByName: string | null;
  takenAt: number | null;
}

export interface RoomState {
  code: string; // e.g. warkursigame01
  roomName?: string;
  hostId: string;
  hostName: string;
  winnerCount: number; // custom 1..20
  maxPlayers: number; // custom 2..50
  gameMode?: GameMode;
  prizes: string[]; // length === winnerCount (all empty strings for FRIEND mode)
  regDurationMin: number; // custom 1..60
  allowEarlyClose: boolean; // whether host can close registration before timer ends
  regEndsAt: number; // server timestamp ms
  registrationClosed: boolean;
  track: MusicTrack;
  phase: RoomPhase;
  round: number;
  isWinnerZone: boolean;
  players: PlayerState[];
  chairs: ChairState[];
  musicStartAt: number | null; // server timestamp ms
  musicStopAt: number | null; // server timestamp ms
  trackOffsetSec: number; // resume offset in seconds
  grabDeadlineAt: number | null; // server timestamp ms
  roundIntroEndsAt: number | null;
  roundResultEndsAt: number | null;
  lastEliminatedIds: string[];
  lastEliminatedNames: string[];
  lastEventMessage: string | null;
  serverNow: number;
  createdAt?: number;
}

export interface WinnerHistoryRecord {
  id: string;
  roomCode: string;
  finishedAt: number;
  trackName: string;
  winners: WinnerEntry[];
}

export interface OwnerRoomSummary {
  code: string;
  roomName?: string;
  hostName: string;
  phase: RoomPhase;
  playerCount: number;
  connectedCount: number;
  winnerCount: number;
  allowEarlyClose: boolean;
  registrationClosed: boolean;
  createdAt: number;
}

export interface OwnerDashboardData {
  nextLinkNumber: number;
  nextLinkPreview: string;
  rooms: OwnerRoomSummary[];
  winnerHistory: WinnerHistoryRecord[];
  ownerPasswordSource: 'env' | 'claimed';
}

export interface PublicRoomListItem {
  code: string;
  roomName?: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  winnerCount: number;
  gameMode?: GameMode;
  phase: RoomPhase;
  registrationClosed: boolean;
  trackName: string;
  artworkUrl: string;
  createdAt: number;
}

export interface WinnerEntry {
  rank: number;
  playerId: string;
  name: string;
  color: string;
  prize: string;
}

export type ServerMessage =
  | { type: 'ROOM_SYNC'; room: RoomState; playerId: string }
  | { type: 'PLAYER_JOINED'; player: PlayerState; room: RoomState }
  | { type: 'PLAYER_UPDATED'; room: RoomState }
  | { type: 'ROOM_UPDATED'; room: RoomState }
  | { type: 'EARLY_TAP'; chairIndex: number; message: string }
  | { type: 'CHAIR_TAKEN'; chairIndex: number; playerId: string; playerName: string; room: RoomState }
  | { type: 'CHAIR_REJECTED'; chairIndex: number; message: string }
  | { type: 'ROOM_DELETED'; message: string }
  | { type: 'ERROR'; message: string }
  | { type: 'PONG'; serverNow: number };

export type ClientMessage =
  | { type: 'JOIN_ROOM'; code: string; playerId?: string; name?: string }
  | { type: 'READY_AUDIO' }
  | { type: 'START_GAME' }
  | { type: 'CLOSE_REGISTRATION' }
  | { type: 'EXTEND_REGISTRATION'; extraMinutes: number }
  | { type: 'TAP_CHAIR'; chairIndex: number }
  | { type: 'PLAY_AGAIN' }
  | { type: 'ADD_BOT' }
  | { type: 'CLEAR_BOTS' }
  | { type: 'PING' };

export const PLAYER_COLORS: Array<{ body: string; accent: string }> = [
  { body: '#FF2D55', accent: '#B3002D' },
  { body: '#00C2FF', accent: '#0073B3' },
  { body: '#FFD600', accent: '#B38600' },
  { body: '#00E676', accent: '#008E46' },
  { body: '#FF7A00', accent: '#B34D00' },
  { body: '#FF4FD8', accent: '#A81C8C' },
  { body: '#4D7CFF', accent: '#1A3DB3' },
  { body: '#2CE8D5', accent: '#0E9185' },
  { body: '#FF5252', accent: '#A81B1B' },
  { body: '#C6FF00', accent: '#7CA300' },
  { body: '#FFA726', accent: '#B56300' },
  { body: '#5C6BC0', accent: '#2C387E' },
];

export const CREATOR_WATERMARK = 'web dibuat oleh faiz +3721 @istamina';
export const PUBLIC_APP_URL = 'https://warkursigame.vercel.app';

