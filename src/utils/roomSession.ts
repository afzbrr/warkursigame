// Persistent per-room session registry so hosts and returning players
// are automatically recognized when leaving/reloading/re-entering a room.
const SESSIONS_KEY = 'wkg_room_sessions_v1';
const MAX_SAVED_SESSIONS = 50;

export interface SavedRoomSession {
  playerId: string;
  isHost: boolean;
  playerName: string;
  roomCreatedAt: number;
  updatedAt: number;
}

type SessionMap = Record<string, SavedRoomSession>;

function readSessionMap(): SessionMap {
  try {
    const raw = window.localStorage.getItem(SESSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as SessionMap;
  } catch {
    return {};
  }
}

function writeSessionMap(map: SessionMap): void {
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_SAVED_SESSIONS) {
      entries.sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0));
      const trimmed: SessionMap = {};
      for (const [k, v] of entries.slice(0, MAX_SAVED_SESSIONS)) {
        trimmed[k] = v;
      }
      window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(trimmed));
      return;
    }
    window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getAllSavedRoomSessions(): SessionMap {
  return readSessionMap();
}

export function getSavedRoomSession(codeRaw: string): SavedRoomSession | null {
  const code = codeRaw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!code) return null;
  const map = readSessionMap();
  const entry = map[code];
  if (!entry || typeof entry.playerId !== 'string' || !entry.playerId) return null;
  return entry;
}

export function saveRoomSession(
  codeRaw: string,
  session: Omit<SavedRoomSession, 'updatedAt'>
): void {
  const code = codeRaw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!code || !session.playerId) return;
  const map = readSessionMap();
  map[code] = {
    ...session,
    updatedAt: Date.now(),
  };
  writeSessionMap(map);
}

export function removeRoomSession(codeRaw: string): void {
  const code = codeRaw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!code) return;
  const map = readSessionMap();
  if (code in map) {
    delete map[code];
    writeSessionMap(map);
  }
}
