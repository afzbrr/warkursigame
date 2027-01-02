import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomPhase, RoomState } from './shared/types.ts';
import { gameAudio } from './audio/gameAudio.ts';
import {
  getMinPlayersToStart,
  hostAdvanceOrFinish,
  hostResolveRound,
  hostStartMatch,
  hostStartMusicPhase,
  hostStopMusicAndStartGrab,
  markPlayerReadyAudio,
  subscribeRoom,
  tapChairTransaction,
  tryResumeRoomSession,
} from './services/firestoreGame.ts';
import { getOrCreateDeviceId } from './utils/deviceId.ts';
import {
  getSavedRoomSession,
  removeRoomSession,
  saveRoomSession,
} from './utils/roomSession.ts';
import { HomeScreen } from './components/HomeScreen.tsx';
import { CreateRoomScreen } from './components/CreateRoomScreen.tsx';
import { JoinRoomScreen } from './components/JoinRoomScreen.tsx';
import { WarKursi3DRoom } from './components/WarKursi3DRoom.tsx';
import { OwnerPanelModal } from './components/OwnerPanelModal.tsx';

type ViewMode = 'HOME' | 'CREATE' | 'JOIN' | 'ROOM';

function getInitialRoomCodeFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const queryCode = params.get('room') || '';
  if (queryCode) {
    return queryCode.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32);
  }
  const pathSeg = window.location.pathname.split('/').filter(Boolean).pop() || '';
  if (/^warkursigame\d+$/i.test(pathSeg)) {
    return pathSeg.toLowerCase();
  }
  return '';
}

function getFriendlyMessage(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.startsWith('{')) return fallback;
  return msg || fallback;
}

export default function App() {
  const initialInviteCode = useRef(getInitialRoomCodeFromUrl()).current;

  const [view, setView] = useState<ViewMode>(initialInviteCode ? 'JOIN' : 'HOME');
  const [selectedJoinCode, setSelectedJoinCode] = useState<string>(initialInviteCode);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [audioReady, setAudioReady] = useState(false);
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);
  const [earlyTapAlert, setEarlyTapAlert] = useState<{ id: number; message: string } | null>(null);
  const [chairToast, setChairToast] = useState<{ id: number; message: string } | null>(null);
  const [optimisticChairIndex, setOptimisticChairIndex] = useState<number | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const [ownerOpen, setOwnerOpen] = useState(false);

  const unsubRoomRef = useRef<(() => void) | null>(null);
  const stopAudioTimerRef = useRef<number | null>(null);
  const phaseTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const transitionInFlightRef = useRef<string>('');
  const transitionRetryCountRef = useRef<Map<string, number>>(new Map());
  const lobbyAutoStartAttemptedRef = useRef<string>('');
  const prevPhaseRef = useRef<RoomPhase | null>(null);
  const prevTakenChairIdsRef = useRef<Map<number, string | null>>(new Map());
  const activeRoomCodeRef = useRef<string>('');
  const activePlayerIdRef = useRef<string>('');
  const seatLockRef = useRef<{
    code: string;
    round: number;
    chairIndex: number;
    status: 'PENDING' | 'COMMITTED';
  } | null>(null);

  activeRoomCodeRef.current = room?.code || '';
  activePlayerIdRef.current = playerId;

  const showTempNotice = useCallback((message: string) => {
    setGlobalNotice(message);
    window.setTimeout(() => {
      setGlobalNotice((prev) => (prev === message ? null : prev));
    }, 3400);
  }, []);

  const resetToHome = useCallback(() => {
    activeRoomCodeRef.current = '';
    activePlayerIdRef.current = '';
    if (unsubRoomRef.current) {
      unsubRoomRef.current();
      unsubRoomRef.current = null;
    }
    if (stopAudioTimerRef.current !== null) {
      clearTimeout(stopAudioTimerRef.current);
      stopAudioTimerRef.current = null;
    }
    if (phaseTimerRef.current !== null) {
      clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    transitionInFlightRef.current = '';
    transitionRetryCountRef.current.clear();
    lobbyAutoStartAttemptedRef.current = '';
    seatLockRef.current = null;
    prevTakenChairIdsRef.current = new Map();
    gameAudio.pause();
    setRoom(null);
    setPlayerId('');
    setAudioReady(false);
    setOptimisticChairIndex(null);
    setView('HOME');
    window.history.replaceState({}, '', '/');
  }, []);

  const attachRoomSubscription = useCallback(
    (code: string) => {
      if (unsubRoomRef.current) {
        unsubRoomRef.current();
        unsubRoomRef.current = null;
      }

      unsubRoomRef.current = subscribeRoom(
        code,
        (nextRoom) => {
          if (!nextRoom) {
            removeRoomSession(code);
            showTempNotice('Room dihapus oleh Owner.');
            resetToHome();
            return;
          }

          // Detect newly grabbed chairs to play SFX & keep local seat lock consistent with server
          const prevMap = prevTakenChairIdsRef.current;
          const nextMap = new Map<number, string | null>();
          const myId = activePlayerIdRef.current;
          let anyNewGrab = false;
          let myConfirmedChairIdx: number | null = null;
          for (const chair of nextRoom.chairs) {
            nextMap.set(chair.index, chair.takenByPlayerId);
            if (myId && chair.takenByPlayerId === myId) {
              myConfirmedChairIdx = chair.index;
            }
            const prevOwner = prevMap.get(chair.index) ?? null;
            if (prevOwner === null && chair.takenByPlayerId !== null) {
              anyNewGrab = true;
            }
          }
          prevTakenChairIdsRef.current = nextMap;

          if (nextRoom.phase !== 'GRAB_CHAIRS') {
            seatLockRef.current = null;
          } else if (myConfirmedChairIdx !== null) {
            seatLockRef.current = {
              code: nextRoom.code,
              round: nextRoom.round,
              chairIndex: myConfirmedChairIdx,
              status: 'COMMITTED',
            };
            setOptimisticChairIndex(myConfirmedChairIdx);
          } else {
            const lock = seatLockRef.current;
            if (lock && lock.code === nextRoom.code && lock.round === nextRoom.round) {
              const lockChair = nextRoom.chairs.find((c) => c.index === lock.chairIndex);
              if (
                lock.status !== 'COMMITTED' &&
                lockChair &&
                lockChair.takenByPlayerId !== null &&
                lockChair.takenByPlayerId !== myId
              ) {
                seatLockRef.current = null;
                setOptimisticChairIndex((curr) => (curr === lock.chairIndex ? null : curr));
              }
            }
          }

          if (anyNewGrab && nextRoom.phase === 'GRAB_CHAIRS') {
            gameAudio.sfxChairGrab();
          }

          setRoom(nextRoom);
        },
        () => {
          showTempNotice('Koneksi ke database terganggu. Mencoba sambung ulang...');
        }
      );
    },
    [resetToHome, showTempNotice]
  );

  // Sync audio playback & exact timestamped stop time (only re-runs when playback-relevant fields change!)
  const roomCode = room?.code || '';
  const roomPhase = room?.phase ?? null;
  const roomRound = room?.round ?? 0;
  const roomMusicStartAt = room?.musicStartAt ?? null;
  const roomMusicStopAt = room?.musicStopAt ?? null;
  const roomTrackOffsetSec = room?.trackOffsetSec ?? 0;
  const roomTrackPreviewUrl = room?.track.previewUrl || '';
  const roomLastEliminatedCount = room?.lastEliminatedIds.length ?? 0;

  useEffect(() => {
    if (!roomCode || !roomPhase) {
      gameAudio.pause();
      if (stopAudioTimerRef.current !== null) {
        clearTimeout(stopAudioTimerRef.current);
        stopAudioTimerRef.current = null;
      }
      prevPhaseRef.current = null;
      return;
    }

    if (roomTrackPreviewUrl) {
      gameAudio.preload(roomTrackPreviewUrl);
    }

    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = roomPhase;

    if (stopAudioTimerRef.current !== null) {
      clearTimeout(stopAudioTimerRef.current);
      stopAudioTimerRef.current = null;
    }

    if (roomPhase !== 'GRAB_CHAIRS') {
      seatLockRef.current = null;
      setOptimisticChairIndex(null);
    }

    if (roomPhase === 'PLAYING_MUSIC') {
      const now = Date.now();
      const elapsedSinceStart = roomMusicStartAt
        ? Math.max(0, (now - roomMusicStartAt) / 1000)
        : 0;
      const startOffset = roomTrackOffsetSec + elapsedSinceStart;

      // Start song fresh at 0:00 when round 1 begins; otherwise sync live to exact timestamp offset
      if (prevPhase !== 'PLAYING_MUSIC') {
        const targetOffset = roomRound === 1 && elapsedSinceStart < 0.8 ? 0 : startOffset;
        gameAudio.playFromOffset(roomTrackPreviewUrl, targetOffset);
      }

      if (roomMusicStopAt) {
        const msUntilStop = roomMusicStopAt - now;
        if (msUntilStop > 0) {
          stopAudioTimerRef.current = window.setTimeout(() => {
            gameAudio.pause();
          }, msUntilStop);
        } else {
          gameAudio.pause();
        }
      }
    } else if (roomPhase === 'GRAB_CHAIRS') {
      gameAudio.pause();
      if (prevPhase === 'PLAYING_MUSIC') {
        gameAudio.sfxStopBuzzer();
      }
    } else if (roomPhase === 'ROUND_RESULT') {
      gameAudio.pause();
      if (prevPhase !== 'ROUND_RESULT' && roomLastEliminatedCount > 0) {
        gameAudio.sfxEliminated();
        setConfettiKey((k) => k + 1);
      }
    } else if (roomPhase === 'FINISHED') {
      gameAudio.pause();
    } else if (roomPhase === 'LOBBY' || roomPhase === 'WAITING_READY') {
      if (audioReady && roomTrackPreviewUrl) {
        gameAudio.playContinuousLoop(roomTrackPreviewUrl);
      }
      if (prevPhase === 'FINISHED' && roomPhase === 'LOBBY') {
        setAudioReady(false);
      }
    } else if (roomPhase === 'ROUND_INTRO') {
      gameAudio.pause();
    }
  }, [
    roomCode,
    roomPhase,
    roomRound,
    roomMusicStartAt,
    roomMusicStopAt,
    roomTrackOffsetSec,
    roomTrackPreviewUrl,
    roomLastEliminatedCount,
    audioReady,
  ]);

  // Host-authoritative game loop timers (runs directly via Firestore on room creator client!)
  useEffect(() => {
    if (phaseTimerRef.current !== null) {
      clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }

    if (!room || !playerId) {
      return;
    }

    const isHost =
      room.hostId === playerId || room.players.some((p) => p.id === playerId && p.isHost);
    if (!isHost) {
      return;
    }

    const code = room.code;
    const now = Date.now();
    const runTransitionOnce = (key: string, fn: () => Promise<unknown>) => {
      if (transitionInFlightRef.current === key) return;
      transitionInFlightRef.current = key;
      fn()
        .then(() => {
          transitionRetryCountRef.current.delete(key);
        })
        .catch(() => {
          if (transitionInFlightRef.current === key) {
            transitionInFlightRef.current = '';
          }
          const retries = transitionRetryCountRef.current.get(key) ?? 0;
          if (retries < 4 && activeRoomCodeRef.current === code) {
            transitionRetryCountRef.current.set(key, retries + 1);
            if (retryTimerRef.current !== null) clearTimeout(retryTimerRef.current);
            retryTimerRef.current = window.setTimeout(() => {
              retryTimerRef.current = null;
              if (activeRoomCodeRef.current === code) {
                runTransitionOnce(key, fn);
              }
            }, 900 + retries * 400);
          }
        });
    };

    if (room.phase === 'LOBBY' || room.phase === 'WAITING_READY') {
      transitionInFlightRef.current = '';
      const minPlayers = getMinPlayersToStart(room.winnerCount);
      const connected = room.players.filter((p) => p.connected);
      if (connected.length >= minPlayers && room.regEndsAt > 0) {
        const key = `${code}-${room.regEndsAt}-${connected.length}`;
        const msUntilAutoStart = Math.max(200, room.regEndsAt - now);
        phaseTimerRef.current = window.setTimeout(() => {
          if (lobbyAutoStartAttemptedRef.current === key) return;
          lobbyAutoStartAttemptedRef.current = key;
          hostStartMatch(code, true).catch(() => {});
        }, msUntilAutoStart);
      }
      return;
    }

    if (room.phase === 'ROUND_INTRO') {
      const delay = room.roundIntroEndsAt ? Math.max(150, room.roundIntroEndsAt - now) : 1200;
      const key = `${code}-r${room.round}-intro`;
      phaseTimerRef.current = window.setTimeout(() => {
        runTransitionOnce(key, () => hostStartMusicPhase(code));
      }, delay);
      return;
    }

    if (room.phase === 'PLAYING_MUSIC') {
      const delay = room.musicStopAt ? Math.max(100, room.musicStopAt - now) : 4500;
      const key = `${code}-r${room.round}-music`;
      phaseTimerRef.current = window.setTimeout(() => {
        runTransitionOnce(key, () => hostStopMusicAndStartGrab(code));
      }, delay);
      return;
    }

    if (room.phase === 'GRAB_CHAIRS') {
      const key = `${code}-r${room.round}-grab`;
      const allTaken =
        room.chairs.length > 0 && room.chairs.every((c) => c.takenByPlayerId !== null);
      if (allTaken) {
        phaseTimerRef.current = window.setTimeout(() => {
          runTransitionOnce(key, () => hostResolveRound(code));
        }, 80);
        return;
      }

      const deadlineDelay = room.grabDeadlineAt ? Math.max(150, room.grabDeadlineAt - now) : 5500;
      phaseTimerRef.current = window.setTimeout(() => {
        runTransitionOnce(key, () => hostResolveRound(code));
      }, deadlineDelay);
      return;
    }

    if (room.phase === 'ROUND_RESULT') {
      const delay = room.roundResultEndsAt ? Math.max(200, room.roundResultEndsAt - now) : 2400;
      const key = `${code}-r${room.round}-result`;
      phaseTimerRef.current = window.setTimeout(() => {
        runTransitionOnce(key, () => hostAdvanceOrFinish(code));
      }, delay);
      return;
    }
  }, [room, playerId]);

  useEffect(() => {
    return () => {
      gameAudio.pause();
      if (unsubRoomRef.current) unsubRoomRef.current();
      if (stopAudioTimerRef.current !== null) clearTimeout(stopAudioTimerRef.current);
      if (phaseTimerRef.current !== null) clearTimeout(phaseTimerRef.current);
      if (retryTimerRef.current !== null) clearTimeout(retryTimerRef.current);
    };
  }, []);

  const enterRoom = useCallback(
    (nextRoom: RoomState, pid: string) => {
      const selfP = nextRoom.players.find((p) => p.id === pid);
      const isHostEntering =
        nextRoom.hostId === pid || Boolean(selfP?.isHost);
      saveRoomSession(nextRoom.code, {
        playerId: pid,
        isHost: isHostEntering,
        playerName: selfP?.name || (isHostEntering ? nextRoom.hostName : ''),
        roomCreatedAt: nextRoom.createdAt ?? 0,
      });
      prevTakenChairIdsRef.current = new Map(
        nextRoom.chairs.map((c) => [c.index, c.takenByPlayerId])
      );
      setRoom(nextRoom);
      setPlayerId(pid);
      setAudioReady(isHostEntering && gameAudio.isPlaying());
      seatLockRef.current = null;
      setOptimisticChairIndex(null);
      setView('ROOM');
      window.history.replaceState({}, '', `/${nextRoom.code}`);
      attachRoomSubscription(nextRoom.code);
    },
    [attachRoomSubscription]
  );

  // Auto-resume saved Host/Player when opening a direct room URL or refreshing the page
  useEffect(() => {
    if (!initialInviteCode) return;
    let cancelled = false;
    const saved = getSavedRoomSession(initialInviteCode);
    const deviceId = getOrCreateDeviceId();
    tryResumeRoomSession(initialInviteCode, saved, deviceId)
      .then((res) => {
        if (cancelled || !res) return;
        enterRoom(res.room, res.playerId);
        if (res.isHost) {
          showTempNotice('Otomatis masuk kembali sebagai Host!');
        } else if (res.playerName) {
          showTempNotice(`Otomatis masuk kembali sebagai ${res.playerName}!`);
        }
      })
      .catch(() => {
        // Leave user on JoinRoomScreen gracefully
      });
    return () => {
      cancelled = true;
    };
  }, [initialInviteCode, enterRoom, showTempNotice]);

  const handleOpenRoomCode = useCallback(
    async (code: string) => {
      const saved = getSavedRoomSession(code);
      if (saved) {
        const res = await tryResumeRoomSession(code, saved, getOrCreateDeviceId());
        if (res) {
          enterRoom(res.room, res.playerId);
          showTempNotice(
            res.isHost
              ? 'Otomatis masuk kembali sebagai Host!'
              : `Otomatis masuk kembali sebagai ${res.playerName}!`
          );
          return;
        }
      }
      setSelectedJoinCode(code);
      setView('JOIN');
    },
    [enterRoom, showTempNotice]
  );

  const handleReadyAudio = useCallback(() => {
    gameAudio.unlock(room?.track.previewUrl || '');
    if (room?.track.previewUrl) {
      gameAudio.playContinuousLoop(room.track.previewUrl);
    }
    setAudioReady(true);
    if (room && playerId && room.players.some((p) => p.id === playerId)) {
      markPlayerReadyAudio(room.code, playerId).catch(() => {});
    }
  }, [room, playerId]);

  const handleStartGame = useCallback(async () => {
    if (!room) return;
    gameAudio.unlock(room.track.previewUrl || '');
    if (room.track.previewUrl) {
      gameAudio.playContinuousLoop(room.track.previewUrl);
    }
    setAudioReady(true);
    try {
      const res = await hostStartMatch(room.code, true);
      if (!res.started && res.message) {
        showTempNotice(res.message);
      }
    } catch (err) {
      showTempNotice(getFriendlyMessage(err, 'Gagal memulai permainan.'));
    }
  }, [room, showTempNotice]);

  const handleUnlockAudioRetry = useCallback(() => {
    if (!room) return;
    gameAudio.unlock(room.track.previewUrl);
    setAudioReady(true);
    if (playerId && room.players.some((p) => p.id === playerId)) {
      markPlayerReadyAudio(room.code, playerId).catch(() => {});
    }
    if (room.phase === 'PLAYING_MUSIC') {
      const elapsedSinceStart = room.musicStartAt
        ? Math.max(0, (Date.now() - room.musicStartAt) / 1000)
        : 0;
      const targetOffset =
        room.round === 1 && elapsedSinceStart < 0.8
          ? 0
          : room.trackOffsetSec + elapsedSinceStart;
      gameAudio.playFromOffset(room.track.previewUrl, targetOffset);
    } else if (
      (room.phase === 'LOBBY' || room.phase === 'WAITING_READY') &&
      room.track.previewUrl
    ) {
      gameAudio.playContinuousLoop(room.track.previewUrl);
    } else {
      gameAudio.sfxReady();
    }
    showTempNotice('Suara aktif & tersinkron!');
  }, [room, playerId, showTempNotice]);

  const handleTapChair = useCallback(
    async (chairIndex: number) => {
      if (!room || !playerId) return;
      const self = room.players.find((p) => p.id === playerId);

      // Monitor-only room creator never participates or triggers tap alerts
      if (room.hostId === playerId && !self) return;

      if (room.phase === 'PLAYING_MUSIC' || room.phase === 'ROUND_INTRO') {
        gameAudio.sfxEarlyTap();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(120);
        }
        const alertId = Date.now();
        setEarlyTapAlert({ id: alertId, message: 'BELUM!' });
        window.setTimeout(() => {
          setEarlyTapAlert((curr) => (curr?.id === alertId ? null : curr));
        }, 950);
        return;
      }

      if (room.phase !== 'GRAB_CHAIRS') return;
      if (!self || !self.alive) return;

      // Repeated taps (2x, 3x, etc.) keep the player firmly seated — never stand up or error!
      const alreadyOwnedChair = room.chairs.find((c) => c.takenByPlayerId === playerId);
      if (self.chairIndex !== null || alreadyOwnedChair) {
        const confirmedIdx = self.chairIndex ?? alreadyOwnedChair?.index ?? chairIndex;
        seatLockRef.current = {
          code: room.code,
          round: room.round,
          chairIndex: confirmedIdx,
          status: 'COMMITTED',
        };
        setOptimisticChairIndex(confirmedIdx);
        return;
      }

      const activeLock = seatLockRef.current;
      if (activeLock && activeLock.code === room.code && activeLock.round === room.round) {
        // Keep sitting on the locked chair while transaction confirms — ignore spam taps cleanly!
        setOptimisticChairIndex(activeLock.chairIndex);
        return;
      }

      const chair = room.chairs.find((c) => c.index === chairIndex);
      if (!chair || (chair.takenByPlayerId !== null && chair.takenByPlayerId !== playerId)) {
        const toastId = Date.now();
        setChairToast({ id: toastId, message: 'KEAMBIL!' });
        window.setTimeout(() => {
          setChairToast((curr) => (curr?.id === toastId ? null : curr));
        }, 900);
        return;
      }

      // Immediately lock seat synchronously & optimistically for snappy tactile feedback
      const targetCode = room.code;
      const targetRound = room.round;
      seatLockRef.current = {
        code: targetCode,
        round: targetRound,
        chairIndex,
        status: 'PENDING',
      };
      setOptimisticChairIndex(chairIndex);
      gameAudio.sfxChairGrab();

      try {
        const result = await tapChairTransaction(targetCode, playerId, self.name, chairIndex);
        if (result.status === 'TAKEN') {
          const seatedIdx = result.chairIndex;
          seatLockRef.current = {
            code: targetCode,
            round: targetRound,
            chairIndex: seatedIdx,
            status: 'COMMITTED',
          };
          setOptimisticChairIndex(seatedIdx);
          const toastId = Date.now();
          setChairToast({ id: toastId, message: `DUDUK DI KURSI #${seatedIdx + 1}!` });
          window.setTimeout(() => {
            setChairToast((curr) => (curr?.id === toastId ? null : curr));
          }, 950);
          if (result.allTaken && self.isHost) {
            hostResolveRound(targetCode).catch(() => {});
          }
        } else {
          // Never clear a committed seat on any late/duplicate failure
          const curLock = seatLockRef.current;
          if (
            curLock &&
            curLock.code === targetCode &&
            curLock.round === targetRound &&
            curLock.chairIndex === chairIndex &&
            curLock.status !== 'COMMITTED'
          ) {
            seatLockRef.current = null;
            setOptimisticChairIndex((curr) => (curr === chairIndex ? null : curr));
          }
          const toastId = Date.now();
          setChairToast({
            id: toastId,
            message: result.message || 'Koneksi sibuk, tap lagi!',
          });
          window.setTimeout(() => {
            setChairToast((curr) => (curr?.id === toastId ? null : curr));
          }, 1050);
        }
      } catch {
        const curLock = seatLockRef.current;
        if (
          curLock &&
          curLock.code === targetCode &&
          curLock.round === targetRound &&
          curLock.chairIndex === chairIndex &&
          curLock.status !== 'COMMITTED'
        ) {
          seatLockRef.current = null;
          setOptimisticChairIndex((curr) => (curr === chairIndex ? null : curr));
        }
        const toastId = Date.now();
        setChairToast({ id: toastId, message: 'Koneksi sibuk, tap lagi!' });
        window.setTimeout(() => {
          setChairToast((curr) => (curr?.id === toastId ? null : curr));
        }, 1050);
      }
    },
    [room, playerId]
  );

  const isIn3DRoom =
    room &&
    (room.phase === 'LOBBY' ||
      room.phase === 'WAITING_READY' ||
      room.phase === 'ROUND_INTRO' ||
      room.phase === 'PLAYING_MUSIC' ||
      room.phase === 'GRAB_CHAIRS' ||
      room.phase === 'ROUND_RESULT' ||
      room.phase === 'FINISHED');

  return (
    <div className="gameshow-bg min-h-dvh w-full flex justify-center relative overflow-x-hidden">
      <div className="gameshow-confetti-layer fixed inset-0 z-0" aria-hidden="true" />

      <main className="relative z-10 w-full max-w-[430px] min-h-dvh flex flex-col">
        {globalNotice && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-[390px] px-4 py-2.5 rounded-xl bg-[#E60012] border-[3px] border-[#050814] shadow-[0_5px_0_#050814] text-center text-[13px] font-bold text-white">
            {globalNotice}
          </div>
        )}

        {view === 'HOME' && (
          <HomeScreen
            onCreateClick={() => setView('CREATE')}
            onJoinClick={() => {
              setSelectedJoinCode('');
              setView('JOIN');
            }}
            onJoinRoomCode={handleOpenRoomCode}
            onOpenOwner={() => setOwnerOpen(true)}
          />
        )}

        {view === 'CREATE' && (
          <CreateRoomScreen
            onBack={() => setView('HOME')}
            onRoomCreated={enterRoom}
          />
        )}

        {view === 'JOIN' && (
          <JoinRoomScreen
            initialCode={selectedJoinCode}
            onBack={() => setView('HOME')}
            onJoined={enterRoom}
          />
        )}

        {view === 'ROOM' && isIn3DRoom && room && (
          <WarKursi3DRoom
            room={room}
            selfId={playerId}
            clockOffsetMs={0}
            audioReady={audioReady}
            optimisticChairIndex={optimisticChairIndex}
            earlyTapAlert={earlyTapAlert}
            chairToast={chairToast}
            confettiKey={confettiKey}
            onReadyAudio={handleReadyAudio}
            onStartGame={handleStartGame}
            onTapChair={handleTapChair}
            onUnlockAudioRetry={handleUnlockAudioRetry}
            onLeave={resetToHome}
            onOpenOwner={() => setOwnerOpen(true)}
          />
        )}
      </main>

      <OwnerPanelModal
        open={ownerOpen}
        onClose={() => setOwnerOpen(false)}
        onActionFeedback={showTempNotice}
      />
    </div>
  );
}
