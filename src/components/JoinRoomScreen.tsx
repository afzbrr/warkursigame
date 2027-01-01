import { useEffect, useState } from 'react';
import { ArrowLeft, LogIn, Users, AlertCircle } from 'lucide-react';
import type { MusicTrack, RoomState } from '../shared/types.ts';
import { getOrCreateDeviceId } from '../utils/deviceId.ts';
import { apiUrl, safeJson } from '../utils/api.ts';

interface RoomPreview {
  code: string;
  roomName?: string;
  hostName: string;
  playerCount: number;
  maxPlayers?: number;
  winnerCount: number;
  registrationClosed: boolean;
  phase: string;
  track: MusicTrack;
  alreadyJoinedName?: string | null;
}

function parseRoomSlugInput(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  const match = trimmed.match(/warkursigame\d+/);
  if (match) return match[0];
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const q = url.searchParams.get('room');
      if (q) return q.toLowerCase().replace(/[^a-z0-9]/g, '');
      const seg = url.pathname.split('/').filter(Boolean).pop() || '';
      return seg.toLowerCase().replace(/[^a-z0-9]/g, '');
    }
  } catch {
    // ignore URL parse error
  }
  return trimmed.replace(/[^a-z0-9]/g, '').slice(0, 32);
}

export function JoinRoomScreen({
  initialCode = '',
  onBack,
  onJoined,
}: {
  initialCode?: string;
  onBack: () => void;
  onJoined: (room: RoomState, playerId: string) => void;
}) {
  const [codeInput, setCodeInput] = useState(initialCode.toLowerCase());

  useEffect(() => {
    setCodeInput(initialCode.toLowerCase());
  }, [initialCode]);

  const [name, setName] = useState('');
  const [preview, setPreview] = useState<RoomPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingSession, setExistingSession] = useState<{
    room: RoomState;
    playerId: string;
    playerName: string;
  } | null>(null);

  const normalizedSlug = parseRoomSlugInput(codeInput);

  useEffect(() => {
    if (normalizedSlug.length < 4) {
      setPreview(null);
      setPreviewError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setChecking(true);
      setPreviewError(null);
      const deviceId = getOrCreateDeviceId();
      fetch(
        apiUrl(`/api/rooms/${encodeURIComponent(normalizedSlug)}?deviceId=${encodeURIComponent(deviceId)}`),
        { signal: controller.signal }
      )
        .then(async (res) => {
          const data = await safeJson<RoomPreview & { error?: string }>(
            res,
            'Room tidak ketemu.'
          );
          if (!res.ok) throw new Error(data.error || 'Room tidak ketemu.');
          setPreview(data);
        })
        .catch((err) => {
          if ((err as Error).name !== 'AbortError') {
            setPreview(null);
            setPreviewError((err as Error).message);
          }
        })
        .finally(() => setChecking(false));
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [normalizedSlug]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setExistingSession(null);

    if (!normalizedSlug) {
      setError('Masukkan link atau kode room dulu!');
      return;
    }
    if (!name.trim()) {
      setError('Isi nama kamu dulu ya!');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(normalizedSlug)}/join`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          deviceId: getOrCreateDeviceId(),
        }),
      });
      const data = await safeJson<{
        error?: string;
        finished?: boolean;
        room?: RoomState;
        playerId?: string;
        existingPlayerId?: string;
        existingPlayerName?: string;
      }>(res, 'Gagal masuk room.');
      if (res.status === 409 && data.finished) {
        setPreview((prev) =>
          prev
            ? { ...prev, phase: 'FINISHED' }
            : {
                code: normalizedSlug,
                hostName: '',
                playerCount: 0,
                winnerCount: 1,
                registrationClosed: true,
                phase: 'FINISHED',
                track: {
                  trackId: '',
                  trackName: '',
                  artistName: '',
                  artworkUrl: '',
                  previewUrl: '',
                  durationMs: 0,
                  previewDurationSec: 30,
                },
              }
        );
        return;
      }
      if (res.status === 409 && data.existingPlayerId && data.room) {
        setError(data.error || 'HP ini sudah terdaftar di room ini.');
        setExistingSession({
          room: data.room,
          playerId: data.existingPlayerId,
          playerName: data.existingPlayerName || 'Pemain',
        });
        return;
      }
      if (!res.ok || !data.room || !data.playerId) {
        throw new Error(data.error || 'Gagal masuk room.');
      }
      onJoined(data.room, data.playerId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const isFinishedRoom = preview?.phase === 'FINISHED';

  if (isFinishedRoom) {
    return (
      <div className="flex flex-col min-h-dvh w-full px-4 py-6 items-center justify-center">
        <div className="poster-panel p-5 w-full max-w-[340px] flex flex-col items-center gap-4 text-center">
          <div className="sticker-tag bg-[#E60012] text-white h-[30px] px-3 rounded-lg text-[11px] flex items-center -rotate-[1.5deg]">
            <span>ROOM SELESAI</span>
          </div>
          <h1
            className="font-poster text-[26px] leading-tight text-[#FFD600]"
            style={{
              WebkitTextStroke: '2px #050814',
              paintOrder: 'stroke fill',
              textShadow: '2px 2px 0 #E60012',
            }}
          >
            ROOM SUDAH SELESAI
          </h1>
          <p className="text-[13px] font-semibold text-white/85 leading-snug">
            Room <span className="text-[#FFD600] font-bold">{preview?.roomName || preview?.code}</span> sudah berakhir dan tidak bisa dimasuki atau dimainkan lagi.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="btn-chunky btn-chunky-blue w-[70%] h-[50px] text-[16px] rounded-xl mt-1"
          >
            <ArrowLeft size={17} strokeWidth={3} />
            <span>KEMBALI</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-dvh w-full px-4 pt-3 pb-6">
      <div className="flex items-center gap-2.5 mb-4">
        <button
          type="button"
          onClick={onBack}
          className="btn-chunky btn-chunky-dark min-w-[38px] min-h-[38px] rounded-xl px-0"
          aria-label="Kembali"
        >
          <ArrowLeft size={18} strokeWidth={3} />
        </button>
        <div className="min-w-0 leading-tight">
          <h1 className="poster-title-blue text-[22px] leading-none text-[#FFD600]">
            MASUK ROOM
          </h1>
          <p className="text-[11px] font-semibold text-white/75 mt-0.5">
            Ketik kode seperti warkursigame01 atau tempel link
          </p>
        </div>
      </div>

      <form onSubmit={handleJoin} className="flex flex-col gap-3">
        <div className="poster-panel p-3.5 flex flex-col gap-3">
          <div>
            <label className="block text-[11px] font-extrabold text-[#FFD600] mb-1.5 uppercase tracking-wide">
              Kode / Link Room
            </label>
            <input
              type="text"
              className="poster-input text-center font-mono text-[16px] font-extrabold"
              placeholder="warkursigame01"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              required
            />

            {checking && (
              <p className="mt-2 text-center text-[11px] font-bold text-[#FFD600]">
                Mengecek room...
              </p>
            )}

            {previewError && (
              <p className="mt-2 text-center text-[12px] font-bold text-[#FF8A94]">
                {previewError}
              </p>
            )}

            {preview && (
              <div className="mt-2.5 px-3 py-2 rounded-xl bg-[#06153a] border border-white/15">
                <div className="text-[14px] font-extrabold text-white truncate">
                  {preview.roomName || preview.hostName}
                </div>
                <div className="flex items-center gap-2 text-[11px] font-bold text-white/75 mt-0.5">
                  <span className="inline-flex items-center gap-1 tabular-nums text-[#FFD600]">
                    <Users size={11} /> {preview.playerCount}
                    {preview.maxPlayers ? `/${preview.maxPlayers}` : ''} peserta
                  </span>
                  <span>·</span>
                  <span className={preview.registrationClosed ? 'text-[#FF8A94]' : 'text-[#00E676]'}>
                    {preview.registrationClosed ? 'Tutup' : 'Terbuka'}
                  </span>
                </div>
              </div>
            )}

            {preview?.alreadyJoinedName && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-[#FFD600]">
                <AlertCircle size={13} className="shrink-0" />
                <span>HP ini sudah terdaftar sebagai {preview.alreadyJoinedName}.</span>
              </div>
            )}
          </div>

          <div className="border-t border-white/10 pt-3">
            <label className="block text-[11px] font-extrabold text-[#FFD600] mb-1.5 uppercase tracking-wide">
              Nama Kamu
            </label>
            <input
              type="text"
              className="poster-input text-[15px]"
              placeholder="Tulis nama panggilan..."
              maxLength={18}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <p className="text-[10px] font-medium text-white/65 mt-1">
              1 perangkat / HP cuma bisa daftar 1 nama di room yang sama.
            </p>
          </div>
        </div>

        {error && (
          <div className="px-3 py-2 rounded-xl bg-[#E60012] border-2 border-[#050814] shadow-[0_3px_0_#050814] text-center text-[12px] font-bold text-white animate-shake">
            {error}
          </div>
        )}

        {existingSession && (
          <button
            type="button"
            onClick={() => onJoined(existingSession.room, existingSession.playerId)}
            className="btn-chunky btn-chunky-yellow w-full min-h-[44px] text-[13px] rounded-xl"
          >
            MASUK KEMBALI SEBAGAI {existingSession.playerName.toUpperCase()}
          </button>
        )}

        <button
          type="submit"
          disabled={submitting || (preview?.registrationClosed ?? false)}
          className="btn-chunky btn-chunky-blue w-full min-h-[48px] text-[17px] rounded-xl"
        >
          <LogIn size={19} strokeWidth={3} />
          <span>{submitting ? 'MASUK...' : 'MASUK RUANGAN!'}</span>
        </button>
      </form>
    </div>
  );
}
