import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, LogIn, Users, AlertCircle } from 'lucide-react';
import type { RoomState } from '../shared/types.ts';
import { getOrCreateDeviceId } from '../utils/deviceId.ts';
import { getSavedRoomSession } from '../utils/roomSession.ts';
import {
  fetchRoomPreview,
  joinRoomInFirestore,
  JoinRoomError,
  tryResumeRoomSession,
  type RoomPreviewData,
} from '../services/firestoreGame.ts';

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
  const submittingRef = useRef(false);

  useEffect(() => {
    setCodeInput(initialCode.toLowerCase());
  }, [initialCode]);

  const [name, setName] = useState('');
  const [preview, setPreview] = useState<RoomPreviewData | null>(null);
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

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setChecking(true);
      setPreviewError(null);
      const deviceId = getOrCreateDeviceId();
      const savedSession = getSavedRoomSession(normalizedSlug);
      try {
        const data = await fetchRoomPreview(normalizedSlug, deviceId, savedSession);
        if (cancelled) return;
        setPreview(data);

        // Auto-enter immediately if this device is recognized as the room Host!
        if (data.rejoinIsHost && data.rejoinPlayerId && data.phase !== 'FINISHED') {
          const resumed = await tryResumeRoomSession(normalizedSlug, savedSession, deviceId);
          if (!cancelled && resumed) {
            onJoined(resumed.room, resumed.playerId);
            return;
          }
        }
      } catch (err) {
        if (cancelled) return;
        setPreview(null);
        const rawMsg = (err as Error).message || '';
        setPreviewError(
          rawMsg.startsWith('{') ? 'Gagal mengecek room. Coba lagi!' : rawMsg || 'Room tidak ketemu.'
        );
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [normalizedSlug, onJoined]);

  const handleResumeDetected = async () => {
    if (!preview?.rejoinPlayerId || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const resumed = await tryResumeRoomSession(
        preview.code,
        getSavedRoomSession(preview.code),
        getOrCreateDeviceId()
      );
      if (resumed) {
        onJoined(resumed.room, resumed.playerId);
      } else {
        setError('Sesi lama tidak ditemukan. Silakan masuk kembali.');
      }
    } catch {
      setError('Gagal masuk kembali. Coba lagi ya!');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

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

    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const { room, playerId } = await joinRoomInFirestore({
        code: normalizedSlug,
        name: name.trim(),
        deviceId: getOrCreateDeviceId(),
      });
      onJoined(room, playerId);
    } catch (err) {
      if (err instanceof JoinRoomError && err.finished) {
        setPreview((prev) =>
          prev
            ? { ...prev, phase: 'FINISHED' }
            : {
                code: normalizedSlug,
                roomName: normalizedSlug,
                hostName: '',
                playerCount: 0,
                maxPlayers: 12,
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
                alreadyJoinedName: null,
                rejoinPlayerId: null,
                rejoinIsHost: false,
                roomCreatedAt: 0,
              }
        );
        return;
      }
      if (err instanceof JoinRoomError && err.existingSession) {
        setError(err.message);
        setExistingSession(err.existingSession);
        return;
      }
      const rawMsg = (err as Error).message || '';
      const lower = rawMsg.toLowerCase();
      if (lower.includes('resource-exhausted') || lower.includes('quota')) {
        setError('Server sedang penuh. Tunggu sebentar lalu coba lagi ya!');
      } else if (lower.includes('unavailable') || lower.includes('offline')) {
        setError('Koneksi internet terputus. Cek sinyal lalu coba lagi ya!');
      } else if (lower.includes('aborted') || lower.includes('deadline-exceeded')) {
        setError('Server sedang ramai. Coba pencet masuk sekali lagi ya!');
      } else {
        setError(
          rawMsg.startsWith('{') ? 'Gagal masuk room. Coba lagi ya!' : rawMsg || 'Gagal masuk room.'
        );
      }
    } finally {
      submittingRef.current = false;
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
        <div className="min-w-0 flex-1 leading-tight">
          <h1 className="poster-title-blue text-[22px] leading-none text-[#FFD600]">
            MASUK ROOM
          </h1>
          <p className="text-[11px] font-semibold text-white/75 mt-0.5 truncate">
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
              <div className="mt-2.5 flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FFD600]">
                  <AlertCircle size={13} className="shrink-0" />
                  <span>
                    {preview.rejoinIsHost
                      ? `Terdeteksi sebagai HOST (${preview.alreadyJoinedName})`
                      : `HP ini sudah terdaftar sebagai ${preview.alreadyJoinedName}.`}
                  </span>
                </div>
                {preview.rejoinPlayerId && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleResumeDetected}
                    className={`btn-chunky w-full min-h-[42px] text-[13px] rounded-xl ${
                      preview.rejoinIsHost ? 'btn-chunky-yellow' : 'btn-chunky-green'
                    }`}
                  >
                    {preview.rejoinIsHost
                      ? 'MASUK SEBAGAI HOST'
                      : `LANJUT SEBAGAI ${preview.alreadyJoinedName.toUpperCase()}`}
                  </button>
                )}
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
