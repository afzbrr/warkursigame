import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Share2, Shield } from 'lucide-react';
import { CREATOR_WATERMARK, type RoomState } from '../shared/types.ts';
import { gameAudio } from '../audio/gameAudio.ts';
import { ConfettiBurst, CreatorSticker } from './GameAssets.tsx';

/** Detailed shiny 3D-style Golden Trophy SVG for Juara 1 (slowly spinning/gleaming) */
function Trophy3DSvg({ size = 56 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 110 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="animate-trophy-spin shrink-0"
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
      {/* Curled handles */}
      <path d="M29 24 H17 C11 24 9 32 11 40 C13 48 20 53 32 53" stroke="#050814" strokeWidth="11" strokeLinecap="round" />
      <path d="M29 24 H17 C11 24 9 32 11 40 C13 48 20 53 32 53" stroke="#FFD600" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M81 24 H93 C99 24 101 32 99 40 C97 48 90 53 78 53" stroke="#050814" strokeWidth="11" strokeLinecap="round" />
      <path d="M81 24 H93 C99 24 101 32 99 40 C97 48 90 53 78 53" stroke="#F5A600" strokeWidth="5.5" strokeLinecap="round" />
      {/* Stem & pedestal */}
      <path d="M47 64 H63 L66 80 H44 Z" fill="url(#ovTrophyGold)" stroke="#050814" strokeWidth="3.8" strokeLinejoin="round" />
      <rect x="38" y="77" width="34" height="8" rx="4" fill="#FFD600" stroke="#050814" strokeWidth="3.2" />
      <path d="M28 85 H82 L88 101 H22 Z" fill="url(#ovTrophyBase)" stroke="#050814" strokeWidth="3.8" strokeLinejoin="round" />
      <rect x="36" y="90" width="38" height="6" rx="2.5" fill="#FFD600" stroke="#050814" strokeWidth="2.4" />
      {/* Cup body */}
      <path d="M26 17 H84 L79 49 C76 61 66 67 55 67 C44 67 34 61 31 49 Z" fill="url(#ovTrophyGold)" stroke="#050814" strokeWidth="4" strokeLinejoin="round" />
      <rect x="22" y="12" width="66" height="9" rx="4.5" fill="#FFF59D" stroke="#050814" strokeWidth="3.6" />
      {/* Reflection streak */}
      <path d="M35 25 C36 39 39 48 44 54" stroke="rgba(255,255,255,0.75)" strokeWidth="4" strokeLinecap="round" />
      {/* Center red star */}
      <path d="M55 29 L58.4 36.5 L66.5 37.5 L60.3 42.9 L62.1 50.8 L55 46.6 L47.9 50.8 L49.7 42.9 L43.5 37.5 L51.6 36.5 Z" fill="#E60012" stroke="#050814" strokeWidth="2.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Dangling swaying SVG medal for ranks 2, 3, and 4+ */
function HangingMedalSvg({ rank, size = 44 }: { rank: number; size?: number }) {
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
      className="animate-medal-swing shrink-0"
      style={{ animationDelay: `${(rank % 4) * 0.25}s` }}
      aria-hidden="true"
    >
      {/* Hanging ribbons */}
      <path d="M18 3 L30 25 L20 29 L10 7 Z" fill={palette.ribbonL} stroke="#050814" strokeWidth="3" strokeLinejoin="round" />
      <path d="M42 3 L30 25 L40 29 L50 7 Z" fill={palette.ribbonR} stroke="#050814" strokeWidth="3" strokeLinejoin="round" />
      {/* Medal ring & coin */}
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
  const [copied, setCopied] = useState(false);
  const [revealedCount, setRevealedCount] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const [shaking, setShaking] = useState(false);

  const rankedWinners = useMemo(
    () =>
      [...room.players]
        .filter((p) => p.winnerRank !== null && p.winnerRank >= 1)
        .sort((a, b) => (a.winnerRank ?? 99) - (b.winnerRank ?? 99))
        .slice(0, room.winnerCount),
    [room.players, room.winnerCount]
  );

  // When only 1 winner, show most recently eliminated players underneath in order (plain numbers only)
  const lastEliminatedList = useMemo(() => {
    if (room.winnerCount !== 1 && rankedWinners.length > 1) return [];
    const winnerIds = new Set(rankedWinners.map((w) => w.id));
    return [...room.players]
      .filter((p) => !winnerIds.has(p.id) && p.eliminatedRound !== null)
      .sort((a, b) => (b.eliminatedRound ?? 0) - (a.eliminatedRound ?? 0))
      .slice(0, 6);
  }, [room.players, room.winnerCount, rankedWinners]);

  const totalWinners = rankedWinners.length;

  // Reveal bottom-to-top one by one; Juara 1 slams in LAST with shake + confetti + trumpet fanfare!
  useEffect(() => {
    setRevealedCount(0);
    setBurstKey(0);
    setShaking(false);

    if (totalWinners === 0) return;

    const timers: number[] = [];
    for (let step = 1; step <= totalWinners; step++) {
      const delayMs = 420 + (step - 1) * 520;
      const t = window.setTimeout(() => {
        setRevealedCount(step);
        if (step === totalWinners) {
          // Juara 1 revealed!
          setShaking(true);
          setBurstKey((k) => k + 1);
          gameAudio.sfxWinnerFanfare();
          const endShake = window.setTimeout(() => setShaking(false), 450);
          timers.push(endShake);
        }
      }, delayMs);
      timers.push(t);
    }

    return () => {
      timers.forEach((id) => clearTimeout(id));
    };
  }, [room.code, totalWinners]);

  const shareText = useMemo(() => {
    const lines = rankedWinners.map((w, idx) => {
      const rank = w.winnerRank ?? idx + 1;
      const prize = room.prizes[rank - 1] || `Hadiah Juara ${rank}`;
      return `Juara ${rank}: ${w.name} - dapat ${prize}`;
    });
    return `WAR KURSI GAME - PEMENANG\n${lines.join('\n')}\n${CREATOR_WATERMARK}`;
  }, [rankedWinners, room.prizes]);

  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  // A rank at index `idx` (0 = Juara 1) is visible once its bottom-to-top step fires:
  const isRankVisible = (idx: number) => {
    const revealStep = totalWinners - idx;
    return revealedCount >= revealStep;
  };

  return (
    <div
      className={`absolute inset-0 z-30 flex flex-col justify-between px-3.5 pt-3 pb-2.5 overflow-y-auto no-scrollbar ${
        shaking ? 'animate-shake' : ''
      }`}
    >
      {/* Confetti burst when Juara 1 lands */}
      <ConfettiBurst active={burstKey > 0} burstKey={burstKey} />

      {/* Top row: tiny tilted "HASIL AKHIR" sticker & Owner icon */}
      <div className="flex items-center justify-between shrink-0">
        <div className="sticker-tag bg-[#E60012] text-white px-2.5 py-1 rounded-lg text-[10px] -rotate-3">
          <span>HASIL AKHIR</span>
        </div>
        <button
          type="button"
          onClick={onOpenOwner}
          className="btn-chunky btn-chunky-dark min-w-[34px] min-h-[30px] px-2 rounded-lg text-[10px] rotate-2"
          aria-label="Panel Owner"
        >
          <Shield size={12} strokeWidth={3} />
          <span>OWNER</span>
        </button>
      </div>

      {/* Main floating winner stack over darkened 3D room */}
      <div className="flex-1 flex flex-col items-center justify-center gap-3 my-2 min-h-0">
        <h1
          className="font-poster text-[38px] leading-none text-[#FFD600] text-center tracking-tight animate-winner-title shrink-0"
          style={{
            WebkitTextStroke: '3px #050814',
            paintOrder: 'stroke fill',
            textShadow: '3px 3px 0 #050814, 6px 6px 0 #0070FF, 9px 9px 0 #E60012',
          }}
        >
          PEMENANG!
        </h1>

        <div className="w-full max-w-[366px] flex flex-col gap-2.5">
          {rankedWinners.map((winner, idx) => {
            const rank = winner.winnerRank ?? idx + 1;
            const visible = isRankVisible(idx);
            const prize = room.prizes[rank - 1] || `Hadiah Juara ${rank}`;
            const isSelf = winner.id === selfId;

            if (!visible) {
              // Reserve space cleanly so rows don't jump around as they reveal bottom-to-top
              return (
                <div
                  key={winner.id}
                  className={rank === 1 ? 'min-h-[84px] opacity-0' : 'min-h-[66px] opacity-0'}
                  aria-hidden="true"
                />
              );
            }

            const animClass =
              rank === 1
                ? 'animate-juara1-slam'
                : idx % 2 === 1
                  ? 'animate-winner-left'
                  : 'animate-winner-right';

            const rowClasses =
              rank === 1
                ? 'gold-shimmer-bar bg-gradient-to-r from-[#FFF066] via-[#FFD600] to-[#F5A600] text-[#050814] min-h-[84px] px-3.5 py-2.5 -rotate-[1.5deg]'
                : rank === 2
                  ? 'bg-gradient-to-r from-[#19A0FF] to-[#005BE0] text-white min-h-[68px] px-3 py-2 rotate-[1.2deg]'
                  : rank === 3
                    ? 'bg-gradient-to-r from-[#FF3B4D] to-[#D10012] text-white min-h-[68px] px-3 py-2 -rotate-[1.1deg]'
                    : 'bg-gradient-to-r from-[#0E317A] to-[#071D52] text-white min-h-[62px] px-3 py-2 rotate-[0.9deg]';

            return (
              <div
                key={winner.id}
                className={`relative flex items-center gap-2.5 rounded-2xl border-[3.5px] border-[#050814] shadow-[0_6px_0_#050814] ${animClass} ${rowClasses}`}
              >
                {isSelf && (
                  <span className="absolute -top-2.5 -right-2 z-20 sticker-tag bg-[#E60012] text-white text-[10px] px-2 py-0.5 rounded-md rotate-6">
                    KAMU!
                  </span>
                )}

                {rank === 1 ? <Trophy3DSvg size={62} /> : <HangingMedalSvg rank={rank} size={46} />}

                <div className="min-w-0 flex-1 leading-tight">
                  <div
                    className={`font-poster truncate ${
                      rank === 1 ? 'text-[26px]' : 'text-[20px]'
                    }`}
                    style={
                      rank === 1
                        ? { textShadow: '1.5px 1.5px 0 rgba(255,255,255,0.55)' }
                        : {
                            WebkitTextStroke: '1px #050814',
                            paintOrder: 'stroke fill',
                            textShadow: '2px 2px 0 #050814',
                          }
                    }
                  >
                    {winner.name}
                  </div>
                  <div
                    className={`text-[13px] font-extrabold truncate mt-0.5 ${
                      rank === 1 ? 'text-[#7A000A]' : 'text-[#FFE84D]'
                    }`}
                  >
                    {prize}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Last eliminated list when there is only 1 winner (plain numbers only, no medals) */}
        {lastEliminatedList.length > 0 && revealedCount >= totalWinners && (
          <div className="w-full max-w-[330px] mt-1 flex flex-col gap-1.5 animate-winner-left">
            <div className="text-center font-poster text-[13px] text-[#FFD600] tracking-wide text-outline-dark -rotate-1">
              YANG GUGUR TERAKHIR
            </div>
            <div className="flex flex-col gap-1 px-2">
              {lastEliminatedList.map((p, i) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-[13px] font-bold text-white/95 border-b border-white/15 pb-0.5"
                >
                  <span className="truncate">
                    <span className="text-[#FFD600] font-black mr-1.5">{i + 2}.</span>
                    {p.name}
                    {p.id === selfId && (
                      <span className="ml-1.5 text-[10px] font-black text-[#FF4D5A]">(KAMU)</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2 Chunky 3D Floating Action Buttons + ROOM SELESAI + Verbatim Creator Credit */}
      <div className="flex flex-col items-center gap-2 shrink-0 w-full">
        <div className="sticker-tag bg-[#E60012] text-white text-[10px] px-3 py-0.5 rounded-lg -rotate-1">
          <span>ROOM SELESAI</span>
        </div>
        <div className="flex items-center justify-center gap-2.5 w-full max-w-[340px]">
          <button
            type="button"
            onClick={handleCopy}
            className="btn-chunky btn-chunky-yellow flex-1 min-h-[44px] text-[12px] px-3 rounded-xl -rotate-1"
          >
            {copied ? <Check size={15} strokeWidth={3} /> : <Copy size={15} strokeWidth={3} />}
            <span>{copied ? 'DISALIN' : 'SALIN HASIL'}</span>
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-chunky btn-chunky-green flex-1 min-h-[44px] text-[12px] px-3 rounded-xl no-underline rotate-1"
          >
            <Share2 size={15} strokeWidth={3} />
            <span>SHARE WA</span>
          </a>
        </div>

        <div className="w-full flex items-center justify-between px-1">
          <CreatorSticker className="py-0 text-left w-auto" />
          <button
            type="button"
            onClick={onLeave}
            className="text-[11px] font-bold text-white/90 hover:text-[#FFD600] underline bg-transparent border-0 cursor-pointer shrink-0 text-outline-dark"
          >
            Kembali ke Menu
          </button>
        </div>
      </div>
    </div>
  );
}
