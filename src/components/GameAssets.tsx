import React, { useMemo } from 'react';
import { CREATOR_WATERMARK } from '../shared/types.ts';

/** Mandatory creator watermark rendered verbatim in 3 places */
export function CreatorSticker({ className = '' }: { className?: string }) {
  return (
    <div className={`w-full text-center py-2 shrink-0 select-text z-30 ${className}`}>
      <span className="creator-sticker">{CREATOR_WATERMARK}</span>
    </div>
  );
}

/** 3D SVG Chair — red when open, bright electric blue when taken, glowing yellow when hot */
export function Chair3DSvg({
  variant = 'red',
  size = 56,
  className = '',
}: {
  variant?: 'red' | 'blue' | 'yellow' | 'logo';
  size?: number;
  className?: string;
}) {
  const palette = {
    red: {
      backTop: '#FF3D4F',
      backFront: '#E60012',
      backSide: '#9E000C',
      seatTop: '#FF5263',
      seatFront: '#C70010',
      leg: '#78000A',
      legHighlight: '#B80010',
    },
    blue: {
      backTop: '#47BAFF',
      backFront: '#0070FF',
      backSide: '#00429E',
      seatTop: '#59C3FF',
      seatFront: '#0056CC',
      leg: '#002F73',
      legHighlight: '#0052C7',
    },
    yellow: {
      backTop: '#FFF066',
      backFront: '#FFD600',
      backSide: '#B38900',
      seatTop: '#FFE94D',
      seatFront: '#E0B000',
      leg: '#8A6700',
      legHighlight: '#C79600',
    },
    logo: {
      backTop: '#FF4757',
      backFront: '#E60012',
      backSide: '#8F000B',
      seatTop: '#FFE433',
      seatFront: '#E0A800',
      leg: '#003E99',
      legHighlight: '#0070FF',
    },
  }[variant];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 86"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Ground drop shadow */}
      <ellipse cx="40" cy="77" rx="26" ry="7" fill="rgba(5,8,20,0.48)" />

      {/* Back legs */}
      <rect x="20" y="50" width="6" height="22" rx="2.5" fill={palette.leg} stroke="#050814" strokeWidth="2.5" />
      <rect x="54" y="50" width="6" height="22" rx="2.5" fill={palette.leg} stroke="#050814" strokeWidth="2.5" />

      {/* Chair backrest 3D extrusion */}
      <path
        d="M22 14 L58 14 C62 14 64 17 64 21 L62 43 L18 43 L16 21 C16 17 18 14 22 14 Z"
        fill={palette.backSide}
        stroke="#050814"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Chair backrest front face */}
      <path
        d="M22 10 L58 10 C61 10 63 13 63 16 L60 39 L20 39 L17 16 C17 13 19 10 22 10 Z"
        fill={palette.backFront}
        stroke="#050814"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Backrest glossy highlight */}
      <path
        d="M24 14 H56 C58 14 59 16 59 18 V20 H21 V18 C21 16 22 14 24 14 Z"
        fill={palette.backTop}
      />

      {/* Seat cushion 3D side */}
      <path
        d="M12 48 L68 48 L64 60 L16 60 Z"
        fill={palette.seatFront}
        stroke="#050814"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Seat cushion top */}
      <path
        d="M17 39 L63 39 L68 49 L12 49 Z"
        fill={palette.seatTop}
        stroke="#050814"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Seat inner sheen */}
      <path
        d="M22 42 H58 L61 46 H19 Z"
        fill="rgba(255,255,255,0.28)"
      />

      {/* Front legs */}
      <rect x="17" y="56" width="7" height="22" rx="3" fill={palette.legHighlight} stroke="#050814" strokeWidth="2.5" />
      <rect x="56" y="56" width="7" height="22" rx="3" fill={palette.legHighlight} stroke="#050814" strokeWidth="2.5" />
    </svg>
  );
}

/** Cute Cartoon Stickman Player Character with name floating right above head */
export function StickmanCharacter({
  color,
  accentColor,
  eliminated = false,
  sitting = false,
  dancing = false,
  size = 44,
  isSelf = false,
  name,
  showName = true,
  className = '',
}: {
  color: string;
  accentColor?: string;
  eliminated?: boolean;
  sitting?: boolean;
  dancing?: boolean;
  size?: number;
  isSelf?: boolean;
  name?: string;
  showName?: boolean;
  className?: string;
}) {
  const strokeColor = eliminated ? '#8C96A8' : color;
  const height = Math.round(size * 1.24);

  return (
    <div className={`inline-flex flex-col items-center pointer-events-none ${className}`}>
      {showName && name && (
        <span
          className={`mb-0.5 max-w-[84px] truncate rounded-md px-1.5 py-0.5 text-[10px] font-extrabold leading-none border-2 border-[#050814] shadow-[1.5px_1.5px_0_#050814] ${
            isSelf
              ? 'bg-[#FFD600] text-[#050814]'
              : eliminated
                ? 'bg-[#667085] text-white'
                : 'bg-[#061844] text-white'
          }`}
        >
          {name}
        </span>
      )}
      <div className={`${dancing && !eliminated && !sitting ? 'char-dancing' : ''} ${eliminated ? 'opacity-80' : ''}`}>
        <svg
          width={size}
          height={height}
          viewBox="0 0 60 74"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Optional crown for self */}
          {isSelf && !eliminated && (
            <path
              d="M23 4 L26.5 9 L30 3 L33.5 9 L37 4 L36 12 H24 Z"
              fill="#FFD600"
              stroke="#050814"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          )}

          {/* Ground shadow when standing */}
          {!sitting && (
            <ellipse cx="30" cy="69" rx="14" ry="4" fill="rgba(5,8,20,0.45)" />
          )}

          {/* Body outline (thick black behind colored stick) */}
          <line x1="30" y1="31" x2="30" y2={sitting ? '50' : '51'} stroke="#050814" strokeWidth="9" strokeLinecap="round" />
          <line x1="30" y1="31" x2="30" y2={sitting ? '50' : '51'} stroke={strokeColor} strokeWidth="5" strokeLinecap="round" />

          {/* Arms */}
          {dancing && !eliminated && !sitting ? (
            <>
              <path d="M30 38 L13 28 L9 20" stroke="#050814" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M30 38 L13 28 L9 20" stroke={strokeColor} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M30 38 L47 28 L51 20" stroke="#050814" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M30 38 L47 28 L51 20" stroke={strokeColor} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : sitting ? (
            <>
              <path d="M30 38 L15 44 L17 51" stroke="#050814" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M30 38 L15 44 L17 51" stroke={strokeColor} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M30 38 L45 44 L43 51" stroke="#050814" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M30 38 L45 44 L43 51" stroke={strokeColor} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : (
            <>
              <path d="M30 37 L14 44" stroke="#050814" strokeWidth="8.5" strokeLinecap="round" />
              <path d="M30 37 L14 44" stroke={strokeColor} strokeWidth="4.5" strokeLinecap="round" />
              <path d="M30 37 L46 44" stroke="#050814" strokeWidth="8.5" strokeLinecap="round" />
              <path d="M30 37 L46 44" stroke={strokeColor} strokeWidth="4.5" strokeLinecap="round" />
            </>
          )}

          {/* Legs */}
          {sitting ? (
            <>
              <path d="M30 49 L19 53 L19 65" stroke="#050814" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M30 49 L19 53 L19 65" stroke={accentColor || strokeColor} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M30 49 L41 53 L41 65" stroke="#050814" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M30 49 L41 53 L41 65" stroke={accentColor || strokeColor} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : (
            <>
              <path d="M30 50 L18 67" stroke="#050814" strokeWidth="8.5" strokeLinecap="round" />
              <path d="M30 50 L18 67" stroke={accentColor || strokeColor} strokeWidth="4.5" strokeLinecap="round" />
              <path d="M30 50 L42 67" stroke="#050814" strokeWidth="8.5" strokeLinecap="round" />
              <path d="M30 50 L42 67" stroke={accentColor || strokeColor} strokeWidth="4.5" strokeLinecap="round" />
            </>
          )}

          {/* Stickman Round Head */}
          <circle
            cx="30"
            cy="21"
            r="12"
            fill={eliminated ? '#B0B8C7' : '#FFFFFF'}
            stroke="#050814"
            strokeWidth="3.5"
          />
          {/* Colored headband for instant player identity */}
          <path
            d="M19 16 C22 10 38 10 41 16"
            stroke={strokeColor}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="30" cy="21" r="12" stroke="#050814" strokeWidth="3.5" fill="none" />

          {/* Face */}
          {eliminated ? (
            <>
              <path d="M23 18 L27 22 M27 18 L23 22" stroke="#050814" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M33 18 L37 22 M37 18 L33 22" stroke="#050814" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M26 27 Q30 24 34 27" stroke="#050814" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            </>
          ) : (
            <>
              <circle cx="25.5" cy="20.5" r="2.1" fill="#050814" />
              <circle cx="34.5" cy="20.5" r="2.1" fill="#050814" />
              {dancing ? (
                <ellipse cx="30" cy="26" rx="3.4" ry="2.8" fill="#050814" />
              ) : (
                <path d="M25.5 25 Q30 29 34.5 25" stroke="#050814" strokeWidth="2.3" strokeLinecap="round" fill="none" />
              )}
            </>
          )}
        </svg>
      </div>
    </div>
  );
}

/** Alias kept for compatibility */
export const CapsuleCharacter = StickmanCharacter;

/** Main WAR KURSI GAME poster logo with 3D chair centered */
export function WarKursiLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`relative inline-flex flex-col items-center select-none ${compact ? 'scale-[0.72]' : 'logo-float'}`}>
      <div className="relative flex flex-col items-center leading-[0.86]">
        {/* WAR */}
        <span
          className="font-poster logo-war relative z-10"
          style={{
            fontSize: compact ? '46px' : '58px',
            transform: 'rotate(-4deg) translateX(-18px)',
          }}
        >
          WAR
        </span>

        {/* 3D Chair nestled between WAR and KURSI */}
        <div
          className="absolute z-20 pointer-events-none"
          style={{
            top: compact ? '16px' : '22px',
            right: compact ? '-6px' : '-10px',
            transform: 'rotate(12deg)',
          }}
        >
          <Chair3DSvg variant="logo" size={compact ? 50 : 62} />
        </div>

        {/* KURSI */}
        <span
          className="font-poster logo-kursi relative z-10 -mt-2"
          style={{
            fontSize: compact ? '52px' : '64px',
            transform: 'rotate(-2deg)',
          }}
        >
          KURSI
        </span>

        {/* GAME tilted yellow sticker on bottom right */}
        <span
          className="font-poster logo-game-sticker absolute z-30 rounded-lg px-2.5 py-0.5 text-[15px]"
          style={{
            bottom: compact ? '-10px' : '-12px',
            right: compact ? '-8px' : '-10px',
          }}
        >
          GAME
        </span>
      </div>
    </div>
  );
}

/** Custom vinyl disc music player (no play/pause/stop controls allowed!) */
export function VinylMusicWidget({
  artworkUrl,
  trackName,
  artistName,
  playing,
  compact = false,
}: {
  artworkUrl: string;
  trackName: string;
  artistName: string;
  playing: boolean;
  compact?: boolean;
}) {
  const discSize = compact ? 50 : 76;

  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border-[3px] border-[#050814] bg-[#081d52] shadow-[0_4px_0_#050814] ${
        compact ? 'px-2.5 py-1.5' : 'px-3.5 py-3'
      }`}
    >
      {/* Spinning Vinyl Disc */}
      <div
        className={`relative shrink-0 rounded-full border-[3px] border-[#050814] bg-[#101420] flex items-center justify-center shadow-[0_3px_0_#050814] ${
          playing ? 'vinyl-spin' : 'vinyl-paused'
        }`}
        style={{ width: discSize, height: discSize }}
      >
        {/* Vinyl grooves */}
        <div
          className="absolute inset-1 rounded-full border border-white/15"
          aria-hidden="true"
        />
        <div
          className="absolute inset-2.5 rounded-full border border-white/10"
          aria-hidden="true"
        />
        {/* Album artwork center */}
        <div
          className="relative rounded-full overflow-hidden border-2 border-[#FFD600] bg-[#0066FF] flex items-center justify-center"
          style={{ width: Math.round(discSize * 0.56), height: Math.round(discSize * 0.56) }}
        >
          {artworkUrl ? (
            <img
              src={artworkUrl}
              alt={trackName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-[#E60012]" />
          )}
          {/* Center hole */}
          <div className="w-2.5 h-2.5 rounded-full bg-[#050814] border border-white/60 absolute" />
        </div>
      </div>

      {/* Track Info */}
      <div className="min-w-0 flex-1">
        <div className={`font-bold text-white truncate leading-tight ${compact ? 'text-[13px]' : 'text-[15px]'}`}>
          {trackName}
        </div>
        <div className={`font-medium text-[#FFD600] truncate leading-tight ${compact ? 'text-[11px]' : 'text-[13px]'}`}>
          {artistName}
        </div>
      </div>

      {/* Sound wave equalizer bars */}
      <div className="flex items-end gap-[3px] h-7 shrink-0 pr-0.5" aria-hidden="true">
        {[0, 120, 240, 80, 180].map((delay, i) => (
          <span
            key={i}
            className={`w-[4px] rounded-full ${
              i % 2 === 0 ? 'bg-[#FFD600]' : 'bg-[#00A6FF]'
            } ${playing ? 'eq-bar' : 'opacity-35'}`}
            style={{
              height: playing ? `${16 + (i % 3) * 6}px` : '6px',
              animationDelay: `${delay}ms`,
              animationDuration: `${420 + i * 70}ms`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** Lightweight CSS Confetti Burst */
export function ConfettiBurst({ active, burstKey }: { active: boolean; burstKey: number | string }) {
  const pieces = useMemo(() => {
    const colors = ['#FFD600', '#E60012', '#0070FF', '#FFFFFF', '#00E676', '#FF7A00'];
    return Array.from({ length: 34 }, (_, idx) => {
      const left = ((idx * 29 + 7) % 98) + 1;
      const drift = ((idx % 2 === 0 ? 1 : -1) * (18 + ((idx * 17) % 65)));
      const dur = 1.9 + ((idx * 13) % 14) / 10;
      const delay = ((idx * 7) % 9) * 0.06;
      const w = 7 + (idx % 3) * 3;
      const h = 11 + (idx % 2) * 5;
      return {
        id: `${burstKey}-${idx}`,
        color: colors[idx % colors.length],
        left: `${left}%`,
        drift: `${drift}px`,
        dur: `${dur}s`,
        delay: `${delay}s`,
        w,
        h,
      };
    });
  }, [burstKey]);

  if (!active) return null;

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-50" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece rounded-[2px] border border-[#050814]/50"
          style={
            {
              left: p.left,
              width: p.w,
              height: p.h,
              backgroundColor: p.color,
              animationDelay: p.delay,
              '--drift-x': p.drift,
              '--fall-dur': p.dur,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

export function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}
