import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Search,
  Trophy,
  Clock,
  Disc3,
  RefreshCw,
  Sparkles,
  Volume2,
  Users,
} from 'lucide-react';
import type { GameMode, MusicTrack, RoomState } from '../shared/types.ts';
import { gameAudio } from '../audio/gameAudio.ts';
import { getOrCreateDeviceId } from '../utils/deviceId.ts';
import { createRoomInFirestore } from '../services/firestoreGame.ts';
import { VinylMusicWidget } from './GameAssets.tsx';

export function CreateRoomScreen({
  onBack,
  onRoomCreated,
}: {
  onBack: () => void;
  onRoomCreated: (room: RoomState, playerId: string) => void;
}) {
  const [gameMode, setGameMode] = useState<GameMode>('PRIZE');
  const [roomName, setRoomName] = useState('');
  const [hostName, setHostName] = useState('');
  const [maxPlayers, setMaxPlayers] = useState<number | null>(null);
  const [maxPlayersInput, setMaxPlayersInput] = useState('');
  const [winnerCount, setWinnerCount] = useState<number | null>(null);
  const [winnerInput, setWinnerInput] = useState('');
  const [prizes, setPrizes] = useState<string[]>([]);
  const [regDurationMin, setRegDurationMin] = useState<number | null>(null);
  const [regInput, setRegInput] = useState('');

  const isFriendMode = gameMode === 'FRIEND';

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MusicTrack[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<MusicTrack | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Keep prizes array aligned with winnerCount
  useEffect(() => {
    if (!winnerCount || winnerCount < 1) return;
    setPrizes((prev) => {
      if (prev.length === winnerCount) return prev;
      if (prev.length > winnerCount) return prev.slice(0, winnerCount);
      return [...prev, ...Array(winnerCount - prev.length).fill('')];
    });
  }, [winnerCount]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const parseItunesResults = (results: unknown): MusicTrack[] => {
      if (!Array.isArray(results)) return [];
      const tracks: MusicTrack[] = [];
      for (const raw of results) {
        const item = raw as {
          trackId?: number;
          trackName?: string;
          artistName?: string;
          artworkUrl100?: string;
          artworkUrl60?: string;
          previewUrl?: string;
          trackTimeMillis?: number;
        };
        if (!item?.trackName || !item?.artistName || !item?.previewUrl) continue;
        if (!item.previewUrl.startsWith('https://')) continue;
        const rawArt = item.artworkUrl100 || item.artworkUrl60 || '';
        const hiResArt = rawArt.startsWith('https://')
          ? rawArt.replace('100x100bb', '300x300bb').replace('60x60bb', '300x300bb')
          : '';
        tracks.push({
          trackId: String(item.trackId ?? `${item.trackName}-${item.artistName}`),
          trackName: item.trackName,
          artistName: item.artistName,
          artworkUrl: hiResArt,
          previewUrl: item.previewUrl,
          durationMs: typeof item.trackTimeMillis === 'number' ? item.trackTimeMillis : 30000,
          previewDurationSec: 29.8,
        });
      }
      return tracks;
    };

    const fetchDirectItunes = async (country?: string): Promise<MusicTrack[]> => {
      const params = new URLSearchParams({
        term: trimmed,
        media: 'music',
        entity: 'song',
        limit: '15',
      });
      if (country) params.set('country', country);
      const directRes = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!directRes.ok) return [];
      const directData = (await directRes.json()) as { results?: unknown };
      return parseItunesResults(directData.results);
    };

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        let list: MusicTrack[] = [];

        // 1. Try server/Vercel proxy first
        try {
          const res = await fetch(`/api/music/search?q=${encodeURIComponent(trimmed)}`, {
            signal: controller.signal,
          });
          const contentType = res.headers.get('content-type') || '';
          if (res.ok && contentType.includes('application/json')) {
            const data = (await res.json()) as { tracks?: MusicTrack[] };
            if (Array.isArray(data.tracks)) {
              list = data.tracks;
            }
          }
        } catch (err) {
          if ((err as Error).name === 'AbortError') throw err;
          // Fall through cleanly to direct iTunes HTTPS search
        }

        // 2. Reliable client-side fallback (works on static Vercel/CDN deploys too)
        if (list.length === 0) {
          const idTracks = await fetchDirectItunes('ID');
          list = idTracks;
          if (list.length < 6) {
            const globalTracks = await fetchDirectItunes();
            const seen = new Set(list.map((t) => t.trackId));
            for (const gt of globalTracks) {
              if (!seen.has(gt.trackId)) {
                list.push(gt);
                seen.add(gt.trackId);
              }
            }
          }
          list = list.slice(0, 15);
        }

        setSearchResults(list);
        if (list.length === 0) {
          setSearchError('Lagu tidak ketemu. Coba kata kunci lain!');
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError('Koneksi pencarian musik bermasalah. Coba lagi!');
        }
      } finally {
        setIsSearching(false);
      }
    }, 340);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const applyMaxPlayersPreset = (num: number) => {
    const clamped = Math.max(2, Math.min(50, Math.round(num)));
    setMaxPlayers(clamped);
    setMaxPlayersInput('');
  };

  const applyWinnerCountPreset = (num: number) => {
    const clamped = Math.max(1, Math.min(20, Math.round(num)));
    setWinnerCount(clamped);
    setWinnerInput('');
  };

  const applyRegDurationPreset = (num: number) => {
    const clamped = Math.max(1, Math.min(60, Math.round(num)));
    setRegDurationMin(clamped);
    setRegInput('');
  };

  const clampMaxPlayersInput = () => {
    const trimmed = maxPlayersInput.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setMaxPlayersInput('');
      return;
    }
    const clamped = Math.max(2, Math.min(50, Math.round(parsed)));
    setMaxPlayers(clamped);
    setMaxPlayersInput(String(clamped));
  };

  const clampRegDurationInput = () => {
    const trimmed = regInput.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setRegInput('');
      return;
    }
    const clamped = Math.max(1, Math.min(60, Math.round(parsed)));
    setRegDurationMin(clamped);
    setRegInput(String(clamped));
  };

  const clampWinnerCountInput = () => {
    const trimmed = winnerInput.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setWinnerInput('');
      return;
    }
    const clamped = Math.max(1, Math.min(20, Math.round(parsed)));
    setWinnerCount(clamped);
    setWinnerInput(String(clamped));
  };

  const handlePrizeChange = (idx: number, val: string) => {
    setPrizes((prev) => {
      const next = [...prev];
      next[idx] = val;
      return next;
    });
  };

  const handleSelectTrack = (track: MusicTrack) => {
    setSelectedTrack(track);
    gameAudio.unlock(track.previewUrl);
    gameAudio.playContinuousLoop(track.previewUrl);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!roomName.trim()) {
      setFormError('Isi nama room dulu ya!');
      return;
    }
    if (!hostName.trim()) {
      setFormError(isFriendMode ? 'Isi nama kamu dulu ya!' : 'Isi nama host (pemantau) dulu ya!');
      return;
    }
    if (!maxPlayers) {
      setFormError('Pilih atau isi jumlah peserta dulu ya!');
      return;
    }
    if (!regDurationMin) {
      setFormError('Pilih atau isi waktu daftar (menit) dulu ya!');
      return;
    }
    if (!winnerCount) {
      setFormError('Pilih atau isi jumlah pemenang dulu ya!');
      return;
    }
    if (maxPlayers <= winnerCount) {
      setFormError(
        `Jumlah peserta harus lebih banyak dari jumlah pemenang (minimal ${winnerCount + 1} peserta untuk ${winnerCount} pemenang)!`
      );
      return;
    }
    if (!selectedTrack) {
      setFormError('Pilih 1 lagu dulu dari hasil pencarian!');
      return;
    }

    gameAudio.unlock(selectedTrack.previewUrl);
    gameAudio.playContinuousLoop(selectedTrack.previewUrl);

    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const { room, playerId } = await createRoomInFirestore({
        roomName: roomName.trim(),
        hostName: hostName.trim(),
        deviceId: getOrCreateDeviceId(),
        maxPlayers,
        winnerCount,
        gameMode,
        prizes: isFriendMode
          ? Array.from({ length: winnerCount }, () => '')
          : Array.from(
              { length: winnerCount },
              (_, i) => (prizes[i] || '').trim() || `Hadiah Juara ${i + 1}`
            ),
        regDurationMin,
        track: selectedTrack,
      });
      onRoomCreated(room, playerId);
    } catch (err) {
      const rawMsg = (err as Error).message || '';
      const lower = rawMsg.toLowerCase();
      if (lower.includes('resource-exhausted') || lower.includes('quota')) {
        setFormError('Server sedang penuh (kuota sibuk). Tunggu sebentar lalu coba lagi ya!');
      } else if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('network')) {
        setFormError('Koneksi internet terputus. Cek sinyal lalu coba lagi ya!');
      } else if (lower.includes('aborted') || lower.includes('deadline-exceeded')) {
        setFormError('Server sedang ramai. Pencet GAS BUAT ROOM sekali lagi ya!');
      } else if (rawMsg.startsWith('{') && lower.includes('permission-denied')) {
        setFormError('Gagal menyimpan karena izin database menolak data room. Coba muat ulang halaman ya!');
      } else if (rawMsg.startsWith('{')) {
        setFormError('Gagal menyimpan room ke database. Coba lagi ya!');
      } else {
        setFormError(rawMsg || 'Gagal membuat room. Coba lagi ya!');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-dvh w-full px-3.5 pt-3 pb-10 show-scroll overflow-y-auto">
      {/* Compact Header */}
      <div className="flex items-center gap-2.5 mb-3.5">
        <button
          type="button"
          onClick={() => {
            gameAudio.pause();
            onBack();
          }}
          className="btn-chunky btn-chunky-dark w-[38px] h-[38px] rounded-xl px-0 shrink-0"
          aria-label="Kembali"
        >
          <ArrowLeft size={18} strokeWidth={3} />
        </button>
        <div className="min-w-0 leading-tight">
          <h1 className="poster-title-sm text-[22px] leading-none text-[#FFD600]">
            BUAT ROOM
          </h1>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 flex-1">
        {/* 0. Mode Selector: MAIN BERHADIAH vs MAIN SAMA TEMEN */}
        <div className="poster-panel p-3 flex flex-col gap-2">
          <div className="text-[11px] font-extrabold text-[#FFD600] uppercase tracking-wide">
            Pilih Mode Permainan
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setGameMode('PRIZE')}
              className={`btn-chunky flex-col gap-0.5 py-2.5 px-2 rounded-xl min-h-[64px] ${
                gameMode === 'PRIZE' ? 'btn-chunky-yellow' : 'btn-chunky-dark'
              }`}
            >
              <div className="flex items-center gap-1 text-[12px] font-black leading-none">
                <Trophy size={14} strokeWidth={3} />
                <span>BERHADIAH</span>
              </div>
              <span
                className={`text-[9px] font-bold leading-tight text-center ${
                  gameMode === 'PRIZE' ? 'text-[#050814]/85' : 'text-white/65'
                }`}
              >
                Pakai hadiah · Host mantau
              </span>
            </button>

            <button
              type="button"
              onClick={() => setGameMode('FRIEND')}
              className={`btn-chunky flex-col gap-0.5 py-2.5 px-2 rounded-xl min-h-[64px] ${
                gameMode === 'FRIEND' ? 'btn-chunky-green' : 'btn-chunky-dark'
              }`}
            >
              <div className="flex items-center gap-1 text-[12px] font-black leading-none">
                <Users size={14} strokeWidth={3} />
                <span>SAMA TEMEN</span>
              </div>
              <span
                className={`text-[9px] font-bold leading-tight text-center ${
                  gameMode === 'FRIEND' ? 'text-[#051C0D]/85' : 'text-white/65'
                }`}
              >
                Tanpa hadiah · Host ikut main
              </span>
            </button>
          </div>
        </div>

        {/* 1. Room Name & Your Name (Host) */}
        <div className="poster-panel p-3.5 flex flex-col gap-3">
          <div>
            <label className="block text-[11px] font-extrabold text-[#FFD600] mb-1.5 uppercase tracking-wide">
              1. Nama Room
            </label>
            <input
              type="text"
              className="poster-input h-[42px]"
              placeholder={isFriendMode ? 'Contoh: Mabar Kelas 9A' : 'Contoh: Room Seru RT 05'}
              maxLength={28}
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-extrabold text-[#FFD600] mb-1.5 uppercase tracking-wide">
              {isFriendMode ? 'Nama Kamu (Host)' : 'Nama Host (Pemantau)'}
            </label>
            <input
              type="text"
              className="poster-input h-[42px]"
              placeholder={isFriendMode ? 'Contoh: Faiz, Budi, Siti...' : 'Contoh: Faiz, Admin, Host...'}
              maxLength={18}
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              required
            />
            <p className="text-[10px] font-semibold text-white/65 mt-1">
              {isFriendMode
                ? 'Pembuat room langsung ikut bermain bersama teman.'
                : 'Pembuat room cuma memantau jalannya game (tidak ikut bermain).'}
            </p>
          </div>
        </div>

        {/* 2. Participant Limit & Registration Time */}
        <div className="poster-panel p-3.5 flex flex-col gap-3.5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#FFD600] uppercase tracking-wide">
                <Users size={13} strokeWidth={2.5} />
                2. Jumlah Peserta
              </label>
              <span className="font-mono text-[11px] font-bold text-white/90 tabular-nums">
                {maxPlayers ? `Maks ${maxPlayers} orang` : 'Belum diisi'}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 items-center">
              {[4, 8, 12, 20].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => applyMaxPlayersPreset(num)}
                  className={`btn-chunky w-full min-w-0 h-[38px] text-[13px] rounded-xl px-0 tabular-nums ${
                    maxPlayers === num && maxPlayersInput === '' ? 'btn-chunky-blue' : 'btn-chunky-dark'
                  }`}
                >
                  {num}
                </button>
              ))}
              <input
                type="number"
                min={2}
                max={50}
                placeholder="Isi"
                className="poster-input w-full min-w-0 h-[38px] py-0 px-1 text-[13px] text-center font-mono font-bold tabular-nums"
                value={maxPlayersInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setMaxPlayersInput(val);
                  if (!val.trim()) {
                    setMaxPlayers(null);
                    return;
                  }
                  const parsed = Number(val);
                  if (Number.isFinite(parsed) && parsed >= 2 && parsed <= 50) {
                    setMaxPlayers(Math.round(parsed));
                  }
                }}
                onBlur={clampMaxPlayersInput}
                aria-label="Jumlah peserta kustom"
              />
            </div>
          </div>

          <div className="border-t border-white/10 pt-3">
            <div className="flex items-center justify-between mb-2">
              <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#FFD600] uppercase tracking-wide">
                <Clock size={13} strokeWidth={2.5} />
                Waktu Daftar (Menit)
              </label>
              <span className="font-mono text-[11px] font-bold text-white/90 tabular-nums">
                {regDurationMin ? `${regDurationMin} mnt` : 'Belum diisi'}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 items-center">
              {[1, 3, 5, 10].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => applyRegDurationPreset(min)}
                  className={`btn-chunky w-full min-w-0 h-[38px] text-[13px] rounded-xl px-0 tabular-nums ${
                    regDurationMin === min && regInput === '' ? 'btn-chunky-blue' : 'btn-chunky-dark'
                  }`}
                >
                  {min}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={60}
                placeholder="Isi"
                className="poster-input w-full min-w-0 h-[38px] py-0 px-1 text-[13px] text-center font-mono font-bold tabular-nums"
                value={regInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setRegInput(val);
                  if (!val.trim()) {
                    setRegDurationMin(null);
                    return;
                  }
                  const parsed = Number(val);
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 60) {
                    setRegDurationMin(Math.round(parsed));
                  }
                }}
                onBlur={clampRegDurationInput}
                aria-label="Waktu daftar kustom"
              />
            </div>
          </div>
        </div>

        {/* 3. Winner Count & Dynamic Prizes */}
        <div className="poster-panel p-3.5 flex flex-col gap-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#FFD600] uppercase tracking-wide">
                <Trophy size={13} strokeWidth={2.5} />
                3. Jumlah Pemenang
              </label>
              <span className="font-mono text-[11px] font-bold text-white/90 tabular-nums">
                {winnerCount ? `${winnerCount} juara` : 'Belum diisi'}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5 items-center">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => applyWinnerCountPreset(num)}
                  className={`btn-chunky w-full min-w-0 h-[38px] text-[13px] rounded-xl px-0 tabular-nums ${
                    winnerCount === num && winnerInput === '' ? 'btn-chunky-yellow' : 'btn-chunky-dark'
                  }`}
                >
                  {num}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={20}
                placeholder="Isi"
                className="poster-input w-full min-w-0 h-[38px] py-0 px-1 text-[13px] text-center font-mono font-bold tabular-nums"
                value={winnerInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setWinnerInput(val);
                  if (!val.trim()) {
                    setWinnerCount(null);
                    return;
                  }
                  const parsed = Number(val);
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) {
                    setWinnerCount(Math.round(parsed));
                  }
                }}
                onBlur={clampWinnerCountInput}
                aria-label="Jumlah pemenang kustom"
              />
            </div>
          </div>

          {!isFriendMode && (
            <div className="border-t border-white/10 pt-3">
              <div className="text-[11px] font-extrabold text-[#FFD600] mb-2 uppercase tracking-wide">
                Daftar Hadiah
              </div>
              {winnerCount && winnerCount > 0 ? (
                <div className="flex flex-col gap-2 max-h-[175px] overflow-y-auto show-scroll pr-0.5">
                  {Array.from({ length: winnerCount }, (_, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span
                        className={`rounded-lg border-2 border-[#050814] h-[38px] flex items-center justify-center text-[11px] font-black shrink-0 w-[46px] tabular-nums ${
                          i === 0
                            ? 'bg-[#FFD600] text-[#050814]'
                            : i === 1
                              ? 'bg-[#19A0FF] text-white'
                              : 'bg-[#E60012] text-white'
                        }`}
                      >
                        #{i + 1}
                      </span>
                      <input
                        type="text"
                        className="poster-input h-[38px] py-0 px-3 text-[13px] min-w-0 flex-1"
                        placeholder={`Hadiah juara ${i + 1}...`}
                        maxLength={60}
                        value={prizes[i] ?? ''}
                        onChange={(e) => handlePrizeChange(i, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[12px] font-semibold text-white/60 py-1">
                  Pilih atau isi jumlah pemenang dulu untuk mengisi hadiah.
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. Spotify-style Real Music Search */}
        <div className="poster-panel p-3.5">
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#FFD600] uppercase tracking-wide">
              <Disc3 size={13} strokeWidth={2.5} />
              4. Pilih Lagu
            </label>
            <span className="text-[10px] font-semibold text-white/65 shrink-0">
              Stop acak 4–10 dtk
            </span>
          </div>

          {selectedTrack ? (
            <div className="flex flex-col gap-2.5">
              <VinylMusicWidget
                artworkUrl={selectedTrack.artworkUrl}
                trackName={selectedTrack.trackName}
                artistName={selectedTrack.artistName}
                playing={true}
                compact
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => gameAudio.playContinuousLoop(selectedTrack.previewUrl)}
                  className="btn-chunky btn-chunky-green min-h-[38px] text-[11px] rounded-xl px-2"
                >
                  <Volume2 size={14} strokeWidth={3} />
                  PUTAR LAGU
                </button>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.pause();
                    setSelectedTrack(null);
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  className="btn-chunky btn-chunky-blue min-h-[38px] text-[11px] rounded-xl px-2"
                >
                  <RefreshCw size={13} strokeWidth={3} />
                  GANTI LAGU
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="relative">
                <Search
                  size={16}
                  strokeWidth={3}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#FFD600] pointer-events-none"
                />
                <input
                  type="search"
                  className="poster-input h-[42px] pl-10 pr-3"
                  placeholder="Cari lagu atau penyanyi..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoComplete="off"
                />
              </div>

              {searchQuery.trim().length < 2 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {['Tulus', 'Bernadya', 'Mahalini', 'NDX AKA', 'Dewa 19', 'Tiara Andini'].map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setSearchQuery(term)}
                      className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#081C4D] border-2 border-[#050814] text-white hover:bg-[#0070FF] cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              )}

              {isSearching && (
                <div className="mt-2.5 py-3 text-center text-[12px] font-bold text-[#FFD600]">
                  Mencari lagu asli...
                </div>
              )}

              {!isSearching && searchError && (
                <div className="mt-2.5 py-2.5 text-center text-[12px] font-bold text-[#FF8A94]">
                  {searchError}
                </div>
              )}

              {!isSearching && searchResults.length > 0 && (
                <div className="mt-2.5 max-h-[210px] overflow-y-auto show-scroll flex flex-col gap-1.5 pr-0.5">
                  {searchResults.map((track) => (
                    <button
                      key={track.trackId}
                      type="button"
                      onClick={() => handleSelectTrack(track)}
                      className="w-full flex items-center gap-2.5 p-1.5 rounded-xl bg-[#071A47] border-2 border-[#050814] hover:bg-[#0066FF] text-left transition-colors cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-lg overflow-hidden border border-[#050814] shrink-0 bg-[#E60012]">
                        {track.artworkUrl ? (
                          <img
                            src={track.artworkUrl}
                            alt={track.trackName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white font-bold text-xs">
                            ♪
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-bold text-white truncate leading-tight">
                          {track.trackName}
                        </div>
                        <div className="text-[11px] font-medium text-[#FFD600] truncate leading-tight">
                          {track.artistName}
                        </div>
                      </div>
                      <div className="font-mono text-[10px] font-bold text-white/75 tabular-nums shrink-0 pr-1">
                        ~30 dtk
                      </div>
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-2 text-[10px] font-semibold text-white/60 leading-snug">
                Catatan: Katalog lagu publik (iTunes) hanya menyediakan audio preview ±30 detik, otomatis lanjut antar ronde sampai habis lalu mengulang.
              </p>
            </div>
          )}
        </div>

        {formError && (
          <div className="px-3 py-2 rounded-xl bg-[#E60012] border-2 border-[#050814] shadow-[0_3px_0_#050814] text-center text-[12px] font-bold text-white animate-shake">
            {formError}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="btn-chunky btn-chunky-yellow w-full min-h-[50px] text-[17px] mt-1"
        >
          <Sparkles size={18} strokeWidth={3} />
          <span>{submitting ? 'MEMBUAT ROOM...' : 'GAS BUAT ROOM!'}</span>
        </button>
      </form>
    </div>
  );
}
