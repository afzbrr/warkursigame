/**
 * Resolves REST API and WebSocket URLs.
 * - On single-server hosts (AI Studio, Railway, Render, VPS), uses same-origin paths.
 * - On static frontend hosts (e.g. Vercel), set VITE_API_URL to your Node/WebSocket server URL.
 */
const RAW_API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '';
const API_BASE = RAW_API_BASE.trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return API_BASE ? `${API_BASE}${normalized}` : normalized;
}

export function wsUrl(path = '/ws'): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE) {
    try {
      const parsed = new URL(API_BASE);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}${normalized}`;
    } catch {
      // fall back to current origin
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${normalized}`;
}

export const SERVER_MISSING_MSG =
  'Server room belum aktif di Vercel. Deploy file server Node.js ke Railway/Render lalu isi VITE_API_URL di pengaturan Vercel.';

/**
 * Safely parses a JSON response body so empty or HTML 404/405 responses never
 * throw raw "Unexpected end of JSON input" errors.
 */
export async function safeJson<T>(res: Response, fallbackMsg = 'Gagal memproses respons server.'): Promise<T> {
  const raw = await res.text();
  if (!raw || !raw.trim()) {
    if (res.status === 404 || res.status === 405 || res.status === 502 || res.status === 503) {
      throw new Error(SERVER_MISSING_MSG);
    }
    throw new Error(fallbackMsg);
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    if (res.status === 404 || res.status === 405 || raw.trim().startsWith('<')) {
      throw new Error(SERVER_MISSING_MSG);
    }
    throw new Error(fallbackMsg);
  }
}
