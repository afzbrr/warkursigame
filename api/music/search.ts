interface ItunesSearchResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

interface MusicTrack {
  trackId: string;
  trackName: string;
  artistName: string;
  artworkUrl: string;
  previewUrl: string;
  durationMs: number;
  previewDurationSec: number;
}

function isSafeHttpsUrl(raw: string | undefined): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function fetchItunesSongs(query: string, country?: string): Promise<MusicTrack[]> {
  const params = new URLSearchParams({
    term: query,
    media: 'music',
    entity: 'song',
    limit: '15',
  });
  if (country) params.set('country', country);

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
        trackId: String(item.trackId ?? Math.random().toString(36).slice(2, 10)),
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

export default async function handler(
  req: { query?: Record<string, string | string[] | undefined>; method?: string },
  res: {
    status: (code: number) => { json: (body: unknown) => void; end: () => void };
    setHeader: (name: string, value: string) => void;
    json: (body: unknown) => void;
  }
) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const rawQ = req.query?.q;
  const q = (Array.isArray(rawQ) ? rawQ[0] : rawQ || '').trim().slice(0, 80);
  if (q.length < 2) {
    res.status(200).json({ tracks: [] });
    return;
  }

  try {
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
    res.status(200).json({ tracks: merged.slice(0, 15) });
  } catch {
    res.status(200).json({ tracks: [] });
  }
}
