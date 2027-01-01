import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Shield } from 'lucide-react';
import { CREATOR_WATERMARK, type RoomState } from '../shared/types.ts';
import { gameAudio } from '../audio/gameAudio.ts';
import { ConfettiBurst } from './GameAssets.tsx';

/** Upright gleaming Golden Trophy SVG for Juara 1 (36px, no tilt/rotation) */
function Trophy3DSvg({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 110 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="animate-trophy-glow shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ovTrophyGold" x1="20" y1="12" x2="90" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDE0" />
          <stop offset="32%" stopColor="#FFD600" />
          <stop offset="76%" stopColor="#F5A600" />
          <stop offset="100%" stopColor="#BD6E00" />
        </linearGradient>
        <linearGradient id="ovTrophyBase" x1="30" y1="80" x2="80" y2="102" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#19A0FF" />
          <stop offset="100%" stopColor="#003E99" />
        </linearGradient>
      </defs>
      <path d="M29 24 H17 C11 24 9 32 11 40 C13 48 20 53 32 53" stroke="#050814" strokeWidth="11" strokeLinecap="round" />
      <path d="M29 24 H17 C11 24 9 32 11 40 C13 48 20 53 32 53" stroke="#FFD600" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M81 24 H93 C99 24 101 32 99 40 C97 48 90 53 78 53" stroke="#050814" strokeWidth="11" strokeLinecap="round" />
      <path d="M81 24 H93 C99 24 101 32 99 40 C97 48 90 53 78 53" stroke="#F5A600" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M47 64 H63 L66 80 H44 Z" fill="url(#ovTrophyGold)" stroke="#050814" strokeWidth="3.8" strokeLinejoin="round" />
      <rect x="38" y="77" width="34" height="8" rx="4" fill="#FFD600" stroke="#050814" strokeWidth="3.2" />
      <path d="M28 85 H82 L88 101 H22 Z" fill="url(#ovTrophyBase)" stroke="#050814" strokeWidth="3.8" strokeLinejoin="round" />
      <rect x="36" y="90" width="38" height="6" rx="2.5" fill="#FFD600" stroke="#050814" strokeWidth="2.4" />
      <path d="M26 17 H84 L79 49 C76 61 66 67 55 67 C44 67 34 61 31 49 Z" fill="url(#ovTrophyGold)" stroke="#050814" strokeWidth="4" strokeLinejoin="round" />
      <rect x="22" y="12" width="66" height="9" rx="4.5" fill="#FFF59D" stroke="#050814" strokeWidth="3.6" />
      <path d="M35 25 C36 39 39 48 44 54" stroke="rgba(255,255,255,0.75)" strokeWidth="4" strokeLinecap="round" />
      <path d="M55 29 L58.4 36.5 L66.5 37.5 L60.3 42.9 L62.1 50.8 L55 46.6 L47.9 50.8 L49.7 42.9 L43.5 37.5 L51.6 36.5 Z" fill="#E60012" stroke="#050814" strokeWidth="2.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Upright Medal SVG for ranks 2, 3, and 4+ (36px, no tilt/rotation) */
function HangingMedalSvg({ rank, size = 36 }: { rank: number; size?: number }) {
  const palette =
    rank === 2
      ? {
          ribbonL: '#0095FF',
          ribbonR: '#0047AB',
          rim: '#F1F5F9',
          face: '#CBD5E1',
          sheen: '#FFFFFF',
          text: '#050814',
        }
      : rank === 3
        ? {
            ribbonL: '#FF2B3B',
            ribbonR: '#99000C',
            rim: '#FDBA74',
            face: '#D97706',
            sheen: '#FDE68A',
            text: '#050814',
          }
        : {
            ribbonL: '#FFD600',
            ribbonR: '#B38900',
            rim: '#93C5FD',
            face: '#1E40AF',
            sheen: '#DBEAFE',
            text: '#FFFFFF',
          };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 60 66"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <path d="M18 3 L30 25 L20 29 L10 7 Z" fill={palette.ribbonL} stroke="#050814" strokeWidth="3" strokeLinejoin="round" />
      <path d="M42 3 L30 25 L40 29 L50 7 Z" fill={palette.ribbonR} stroke="#050814" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="30" cy="42" r="19" fill={palette.rim} stroke="#050814" strokeWidth="3.5" />
      <circle cx="30" cy="42" r="14" fill={palette.face} stroke="#050814" strokeWidth="2.4" />
      <path d="M21 34 A12 12 0 0 1 39 34" stroke={palette.sheen} strokeWidth="2.4" strokeLinecap="round" opacity="0.72" />
      <text
        x="30"
        y="48"
        textAnchor="middle"
        fill={palette.text}
        fontSize="17"
        fontWeight="900"
        fontFamily="Archivo Black, Impact, sans-serif"
      >
        {rank}
      </text>
    </svg>
  );
}

export function WinnerOverlay({
  room,
  selfId,
  onLeave,
  onOpenOwner,
}: {
  room: RoomState;
  selfId: string;
  onLeave: () => void;
  onOpenOwner: () => void;
}) {
  const [revealedCount, setRevealedCount] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const isFriendMode =
    room.gameMode === 'FRIEND' || room.prizes.every((p) => !String(p ?? '').trim());

  // Build exact winner list 1..room.winnerCount (with defensive fallback ordering from determination rounds)
  const rankedWinners = useMemo(() => {
    const targetCount = Math.min(room.winnerCount, room.players.length);
    const byRank = new Map<number, (typeof room.players)[number]>();
    const usedIds = new Set<string>();

    for (const p of room.players) {
      if (p.winnerRank !== null && p.winnerRank >= 1 && p.winnerRank <= targetCount && !byRank.has(p.winnerRank)) {
        byRank.set(p.winnerRank, p);
        usedIds.add(p.id);
      }
    }

    const fallbackPool = room.players
      .filter((p) => !usedIds.has(p.id))
      .sort((a, b) => {
        if (a.alive !== b.alive) return a.alive ? -1 : 1;
        return (b.eliminatedRound ?? 0) - (a.eliminatedRound ?? 0);
      });

    const result: Array<{ rank: number; player: (typeof room.players)[number] }> = [];
    let fbIdx = 0;
    for (let rank = 1; rank <= targetCount; rank++) {
      const assigned = byRank.get(rank) || fallbackPool[fbIdx++];
      if (assigned) {
        result.push({ rank, player: assigned });
      }
    }
    return result;
  }, [room.players, room.winnerCount]);

  const totalWinners = rankedWinners.length;

  // Reveal straight from bottom-most rank upward; Juara 1 appears LAST with confetti burst + fanfare
  useEffect(() => {
    setRevealedCount(0);
    setBurstKey(0);

    if (totalWinners === 0) return;

    const timers: number[] = [];
    for (let step = 1; step <= totalWinners; step++) {
      const delayMs = 300 + (step - 1) * 420;
      const t = window.setTimeout(() => {
        setRevealedCount(step);
        if (step === totalWinners) {
          setBurstKey((k) => k + 1);
          gameAudio.sfxWinnerFanfare();
        }
      }, delayMs);
      timers.push(t);
    }

    return () => {
      timers.forEach((id) => clearTimeout(id));
    };
  }, [room.code, totalWinners]);

  const isRankVisible = (idx: number) => {
    const revealStep = totalWinners - idx;
    return revealedCount >= revealStep;
  };

  return (
    <div className="absolute inset-0 z-30 flex flex-col p-4 overflow-y-auto overflow-x-hidden no-scrollbar">
      {/* Confetti burst when Juara 1 lands */}
      <ConfettiBurst active={burstKey > 0} burstKey={burstKey} />

      {/* Top row: tiny tilted corner stickers (HASIL AKHIR & OWNER) */}
      <div className="flex items-center justify-between h-[32px] shrink-0 w-full">
        <div className="sticker-tag bg-[#E60012] text-white h-[28px] px-2.5 rounded-lg text-[10px] flex items-center -rotate-[1.5deg]">
          <span>HASIL AKHIR</span>
        </div>
        <button
          type="button"
          onClick={onOpenOwner}
          className="btn-chunky btn-chunky-dark h-[28px] min-h-[28px] px-2.5 rounded-lg text-[10px] rotate-[1.5deg]"
          aria-label="Panel Owner"
        >
          <Shield size={12} strokeWidth={3} />
          <span>OWNER</span>
        </button>
      </div>

      {/* Straight vertical centered stack */}
      <div className="my-auto py-3 w-full flex flex-col items-center">
        {/* Title: PEMENANG! (only this and top corners may be tilted) */}
        <h1
          className="font-poster max-w-[75%] text-[clamp(26px,9vw,34px)] leading-none text-[#FFD600] text-center tracking-tight animate-winner-title shrink-0 whitespace-nowrap"
          style={{
            WebkitTextStroke: '2px #050814',
            paintOrder: 'stroke fill',
            textShadow: '2.5px 2.5px 0 #E60012',
          }}
        >
          PEMENANG!
        </h1>

        {/* Completely STRAIGHT aligned winner rows: 84% width, 58px height for ALL ranks, 10px gap */}
        <div className="w-[84%] flex flex-col gap-[10px] mt-4">
          {rankedWinners.map(({ rank, player }, idx) => {
            const visible = isRankVisible(idx);
            const prize = room.prizes[rank - 1] || `Hadiah Juara ${rank}`;
            const isSelf = player.id === selfId;

            if (!visible) {
              return (
                <div
                  key={`${rank}-${player.id}`}
                  className="w-full h-[58px] opacity-0"
                  aria-hidden="true"
                />
              );
            }

            const rowClasses =
              rank === 1
                ? 'gold-shimmer-bar bg-gradient-to-r from-[#FFF066] via-[#FFD600] to-[#F5A600] text-[#050814]'
                : rank === 2
                  ? 'overflow-hidden bg-gradient-to-r from-[#19A0FF] to-[#005BE0] text-white'
                  : rank === 3
                    ? 'overflow-hidden bg-gradient-to-r from-[#FF3B4D] to-[#D10012] text-white'
                    : 'overflow-hidden bg-gradient-to-r from-[#0E317A] to-[#071D52] text-white';

            return (
              <div
                key={`${rank}-${player.id}`}
                className={`relative w-full h-[58px] px-2.5 flex items-center justify-between gap-2 rounded-xl border-[3px] border-[#050814] shadow-[0_4px_0_#050814] animate-winner-slide-up ${rowClasses}`}
              >
                {/* Left: 36px upright icon + JUARA X above 20px name + straight KAMU badge */}
                <div className="relative z-10 flex items-center gap-2 min-w-0 flex-1">
                  <div className="shrink-0 w-[36px] h-[36px] flex items-center justify-center">
                    {rank === 1 ? <Trophy3DSvg size={36} /> : <HangingMedalSvg rank={rank} size={36} />}
                  </div>

                  <div className="min-w-0 flex-1 leading-none">
                    <div
                      className={`text-[10px] font-black uppercase tracking-wide leading-none mb-0.5 ${
                        rank === 1 ? 'text-[#7A000A]' : 'text-white/85'
                      }`}
                    >
                      JUARA {rank}
                    </div>
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        className="font-poster text-[20px] truncate leading-tight"
                        style={
                          rank === 1
                            ? { textShadow: '1px 1px 0 rgba(255,255,255,0.55)' }
                            : {
                                WebkitTextStroke: '0.8px #050814',
                                paintOrder: 'stroke fill',
                                textShadow: '1.5px 1.5px 0 #050814',
                              }
                        }
                      >
                        {player.name}
                      </span>
                      {isSelf && (
                        <span className="shrink-0 bg-[#E60012] text-white border border-[#050814] rounded px-1 py-[1px] text-[9px] font-black leading-none">
                          KAMU
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Prize (15px, hidden in MAIN SAMA TEMEN mode) */}
                {!isFriendMode && prize && (
                  <div
                    className={`relative z-10 shrink-0 max-w-[38%] text-right text-[15px] font-extrabold leading-tight truncate ${
                      rank === 1 ? 'text-[#7A000A]' : 'text-[#FFE84D]'
                    }`}
                  >
                    {prize}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Straight compact ROOM SELESAI label: fits text width, 28px height, 13px font */}
        <div className="mt-5 w-fit h-[28px] px-3 rounded-lg bg-[#E60012] border-2 border-[#050814] shadow-[0_3px_0_#050814] text-white text-[13px] font-black leading-none flex items-center justify-center shrink-0">
          ROOM SELESAI
        </div>

        {/* ONLY 1 button: compact chunky 3D blue KEMBALI (42% width, 44px height, 16px font, straight) */}
        <button
          type="button"
          onClick={onLeave}
          style={{ width: 'min(42vw, 178px)' }}
          className="mt-3.5 btn-chunky btn-chunky-blue h-[44px] min-h-[44px] text-[16px] px-2 rounded-xl whitespace-nowrap shrink-0"
        >
          <ArrowLeft size={16} strokeWidth={3} />
          <span>KEMBALI</span>
        </button>

        {/* Verbatim creator watermark: bottom center, 13px, single intact line */}
        <div className="mt-4 w-full text-center select-text shrink-0">
          <span
            className="inline-block font-bold text-[13px] leading-tight text-white whitespace-nowrap"
            style={{
              textShadow: '1.5px 1.5px 0 #050814, -1px -1px 0 #050814, 1px -1px 0 #050814, -1px 1px 0 #050814',
            }}
          >
            {CREATOR_WATERMARK}
          </span>
        </div>
      </div>
    </div>
  );
}
