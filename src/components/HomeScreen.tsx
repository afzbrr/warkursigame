import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, LogIn, Radio, Shield, RefreshCw, Users, Trophy } from 'lucide-react';
import type { PublicRoomListItem } from '../shared/types.ts';
import { WarKursiLogo, CreatorSticker, Chair3DSvg } from './GameAssets.tsx';
import { subscribePublicRooms } from '../services/firestoreGame.ts';
import { getAllSavedRoomSessions } from '../utils/roomSession.ts';

export function HomeScreen({
  onCreateClick,
  onJoinClick,
  onJoinRoomCode,
  onOpenOwner,
}: {
  onCreateClick: () => void;
  onJoinClick: () => void;
  onJoinRoomCode: (code: string) => void;
  onOpenOwner: () => void;
}) {
  const [rooms, setRooms] = useState<PublicRoomListItem[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [subKey, setSubKey] = useState(0);

  const loadRooms = useCallback(() => {
    setLoadingRooms(true);
    setRoomsError(null);
    setSubKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const unsub = subscribePublicRooms(
      (list) => {
        setRooms(list);
        setRoomsError(null);
        setLoadingRooms(false);
      },
      () => {
        setLoadingRooms(false);
        setRoomsError('Koneksi ke daftar room terganggu. Pencet tombol segarkan.');
      }
    );
    return () => unsub();
  }, [subKey]);

  const prizeRooms = useMemo(
    () => rooms.filter((r) => r.gameMode !== 'FRIEND'),
    [rooms]
  );
  const friendRooms = useMemo(
    () => rooms.filter((r) => r.gameMode === 'FRIEND'),
    [rooms]
  );

  const getStatusBadge = (room: PublicRoomListItem) => {
    if (room.phase === 'FINISHED') {
      return { label: 'SELESAI', cls: 'bg-[#4B5565] text-white' };
    }
    if (room.registrationClosed || room.phase !== 'LOBBY') {
      return { label: 'MAIN', cls: 'bg-[#FFD600] text-[#050814]' };
    }
    if (room.playerCount >= room.maxPlayers) {
      return { label: 'PENUH', cls: 'bg-[#E60012] text-white' };
    }
    return { label: 'BUKA', cls: 'bg-[#00C853] text-[#051C0D]' };
  };

  const savedSessions = useMemo(
    () => getAllSavedRoomSessions(),
    [rooms, subKey]
  );

  const renderRoomCard = (room: PublicRoomListItem, isFriend: boolean) => {
    const badge = getStatusBadge(room);
    const saved = savedSessions[room.code];
    const isMyHost = Boolean(saved?.isHost && room.phase !== 'FINISHED');
    const isMyRejoin = Boolean(saved && !saved.isHost && room.phase !== 'FINISHED');
    const canJoin =
      isMyHost ||
      isMyRejoin ||
      (!room.registrationClosed &&
        room.phase === 'LOBBY' &&
        room.playerCount < room.maxPlayers);
    return (
      <div
        key={room.code}
        className={`flex items-center gap-2.5 bg-[#06153a] border-2 border-[#050814] rounded-xl px-3 py-2 ${
          isMyHost
            ? 'border-l-4 border-l-[#FFD600] ring-1 ring-[#FFD600]/40'
            : isFriend
              ? 'border-l-4 border-l-[#00C853]'
              : 'border-l-4 border-l-[#FFD600]'
        }`}
      >
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-extrabold text-white truncate">
              {room.roomName || room.hostName}
            </span>
            {isMyHost && (
              <span className="text-[8px] font-black px-1.5 py-0.5 rounded border border-[#050814] bg-[#FFD600] text-[#050814] shrink-0">
                HOST
              </span>
            )}
            <span
              className={`text-[8px] font-black px-1.5 py-0.5 rounded border border-[#050814] shrink-0 ${badge.cls}`}
            >
              {badge.label}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-bold text-white/75 mt-0.5 tabular-nums">
            <span className="font-mono text-[#FFD600]">{room.code}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 text-[#00E676]">
              <Users size={10} strokeWidth={3} />
              {room.playerCount}/{room.maxPlayers}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={!canJoin}
          onClick={() => onJoinRoomCode(room.code)}
          className={`btn-chunky px-2.5 min-h-[32px] text-[10px] rounded-lg shrink-0 ${
            canJoin
              ? isMyHost
                ? 'btn-chunky-yellow'
                : isMyRejoin
                  ? 'btn-chunky-blue'
                  : isFriend
                    ? 'btn-chunky-green'
                    : 'btn-chunky-yellow'
              : 'btn-chunky-dark opacity-60'
          }`}
        >
          {isMyHost ? 'MASUK HOST' : isMyRejoin ? 'LANJUT' : canJoin ? 'MASUK' : badge.label}
        </button>
      </div>
    );
  };

  return (
    <div className="flex flex-col min-h-dvh w-full px-4 pt-2 pb-6 relative overflow-y-auto show-scroll">
      {/* Top Bar: Creator Credit + LIVE & OWNER */}
      <div className="flex flex-col gap-1.5 z-20 w-full shrink-0">
        <CreatorSticker className="py-0.5" />
        <div className="flex items-center justify-between w-full">
          <span className="sticker-tag bg-[#E60012] text-white text-[11px] px-2.5 py-0.5 rounded-lg -rotate-3">
            <Radio size={12} strokeWidth={3} />
            LIVE
          </span>
          <button
            type="button"
            onClick={onOpenOwner}
            className="btn-chunky btn-chunky-dark px-2.5 min-h-[32px] text-[10px] rounded-lg"
          >
            <Shield size={12} strokeWidth={3} />
            <span>OWNER</span>
          </button>
        </div>
      </div>

      {/* Hero Logo + Tagline */}
      <div className="flex flex-col items-center justify-center z-20 py-3 shrink-0">
        <div className="mb-3">
          <WarKursiLogo />
        </div>

        <p className="text-[14px] font-bold text-[#FFD600] text-center text-outline-dark tracking-tight">
          Musik berhenti, jangan sampai berdiri!
        </p>

        <div className="mt-3 flex items-end justify-center gap-2.5 pointer-events-none" aria-hidden="true">
          <div className="-rotate-6 opacity-90">
            <Chair3DSvg variant="blue" size={34} />
          </div>
          <div className="-translate-y-0.5">
            <Chair3DSvg variant="red" size={40} />
          </div>
          <div className="rotate-6 opacity-90">
            <Chair3DSvg variant="yellow" size={34} />
          </div>
        </div>
      </div>

      {/* Primary Actions */}
      <div className="w-full grid grid-cols-2 gap-2.5 z-20 shrink-0">
        <button
          type="button"
          onClick={onCreateClick}
          className="btn-chunky btn-chunky-red min-h-[48px] text-[15px] rounded-xl px-2"
        >
          <Plus size={18} strokeWidth={3.5} />
          <span>BUAT ROOM</span>
        </button>

        <button
          type="button"
          onClick={onJoinClick}
          className="btn-chunky btn-chunky-blue min-h-[48px] text-[15px] rounded-xl px-2"
        >
          <LogIn size={18} strokeWidth={3} />
          <span>MASUK ROOM</span>
        </button>
      </div>

      {roomsError && (
        <div className="mt-3 z-20 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#E60012] border-2 border-[#050814] shadow-[0_3px_0_#050814] text-[11px] font-bold text-white shrink-0">
          <span>{roomsError}</span>
          <button
            type="button"
            onClick={loadRooms}
            className="btn-chunky btn-chunky-yellow px-2 min-h-[28px] text-[10px] rounded-lg shrink-0"
          >
            COBA LAGI
          </button>
        </div>
      )}

      {/* Separate Room Lists: ROOM BERHADIAH & ROOM SAMA TEMEN */}
      <div className="flex flex-col gap-3 mt-4 z-20 shrink-0">
        {/* 1. ROOM BERHADIAH */}
        <div className="poster-panel p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-1.5 font-poster text-[13px] text-[#FFD600] tracking-wide">
              <Trophy size={14} strokeWidth={3} />
              ROOM BERHADIAH ({prizeRooms.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setLoadingRooms(true);
                loadRooms();
              }}
              className="btn-chunky btn-chunky-dark min-w-[28px] min-h-[26px] px-1.5 rounded-lg text-[10px]"
              aria-label="Segarkan daftar room"
            >
              <RefreshCw size={11} strokeWidth={3} />
            </button>
          </div>

          {loadingRooms && rooms.length === 0 ? (
            <div className="py-3 text-center text-[12px] font-bold text-[#FFD600]">
              Memuat room berhadiah...
            </div>
          ) : prizeRooms.length === 0 ? (
            <div className="py-3 px-2 text-center text-[12px] font-semibold text-white/75 bg-[#06153a] border border-white/10 rounded-xl">
              Belum ada room berhadiah. Pencet <span className="text-[#FFD600] font-bold">BUAT ROOM</span> → <span className="text-[#FFD600] font-bold">BERHADIAH</span>!
            </div>
          ) : (
            <div className="flex flex-col gap-1.5 max-h-[200px] overflow-y-auto show-scroll pr-0.5">
              {prizeRooms.map((room) => renderRoomCard(room, false))}
            </div>
          )}
        </div>

        {/* 2. ROOM SAMA TEMEN */}
        <div className="poster-panel p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-1.5 font-poster text-[13px] text-[#00E676] tracking-wide">
              <Users size={14} strokeWidth={3} />
              ROOM SAMA TEMEN ({friendRooms.length})
            </span>
          </div>

          {loadingRooms && rooms.length === 0 ? (
            <div className="py-3 text-center text-[12px] font-bold text-[#00E676]">
              Memuat room sama temen...
            </div>
          ) : friendRooms.length === 0 ? (
            <div className="py-3 px-2 text-center text-[12px] font-semibold text-white/75 bg-[#06153a] border border-white/10 rounded-xl">
              Belum ada room sama temen. Pencet <span className="text-[#00E676] font-bold">BUAT ROOM</span> → <span className="text-[#00E676] font-bold">SAMA TEMEN</span>!
            </div>
          ) : (
            <div className="flex flex-col gap-1.5 max-h-[200px] overflow-y-auto show-scroll pr-0.5">
              {friendRooms.map((room) => renderRoomCard(room, true))}
            </div>
          )}
        </div>
      </div>

      {/* Compact How-To-Play Section */}
      <div className="poster-panel mt-3 p-3 z-20 shrink-0">
        <div className="font-poster text-[13px] text-[#FFD600] tracking-wide mb-2">
          CARA MAIN
        </div>
        <div className="flex flex-col gap-2">
          {[
            {
              num: '1',
              cls: 'bg-[#0070FF] text-white',
              text: 'Pilih mode Main Berhadiah (host mantau) atau Main Sama Temen (tanpa hadiah, host ikut main).',
            },
            {
              num: '2',
              cls: 'bg-[#00C853] text-[#051C0D]',
              text: 'Setelah pemain cukup atau room penuh, host tinggal pencet START untuk langsung main!',
            },
            {
              num: '3',
              cls: 'bg-[#FFD600] text-[#050814]',
              text: 'Saat musik jalan, kamera mutar mengelilingi kursi. Begitu berhenti, langsung tap kursi kuning!',
            },
            {
              num: '4',
              cls: 'bg-[#E60012] text-white',
              text: 'Yang tidak dapat kursi gugur. Ronde lanjut sampai tersisa sesuai jumlah pemenang!',
            },
          ].map((step) => (
            <div key={step.num} className="flex items-start gap-2.5">
              <span
                className={`w-5 h-5 rounded-md border-2 border-[#050814] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5 ${step.cls}`}
              >
                {step.num}
              </span>
              <p className="text-[12px] font-semibold text-white/90 leading-snug m-0">
                {step.text}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
