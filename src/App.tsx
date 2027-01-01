import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomPhase, RoomState } from './shared/types.ts';
import { gameAudio } from './audio/gameAudio.ts';
import {
  addBotInFirestore,
  clearBotsInFirestore,
  getMinPlayersToStart,
  hostAdvanceOrFinish,
  hostBotPickChair,
  hostResolveRound,
  hostStartMatch,
  hostStartMusicPhase,
  hostStopMusicAndStartGrab,
  markPlayerReadyAudio,
  subscribeRoom,
  tapChairTransaction,
} from './services/firestoreGame.ts';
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
  const botTimersRef = useRef<number[]>([]);
  const botScheduledKeyRef = useRef<string>('');
  const lobbyAutoStartAttemptedRef = useRef<string>('');
  const prevPhaseRef = useRef<RoomPhase | null>(null);
  const prevTakenChairIdsRef = useRef<Map<number, string | null>>(new Map());
  const activeRoomCodeRef = useRef<string>('');
  const activePlayerIdRef = useRef<string>('');

  activeRoomCodeRef.current = room?.code || '';
  activePlayerIdRef.current = playerId;

  const clearBotTimers = useCallback(() => {
    for (const id of botTimersRef.current) {
      clearTimeout(id);
    }
    botTimersRef.current = [];
  }, []);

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
    clearBotTimers();
    botScheduledKeyRef.current = '';
    lobbyAutoStartAttemptedRef.current = '';
    prevTakenChairIdsRef.current = new Map();
    gameAudio.pause();
    setRoom(null);
    setPlayerId('');
    setAudioReady(false);
    setOptimisticChairIndex(null);
    setView('HOME');
    window.history.replaceState({}, '', '/');
  }, [clearBotTimers]);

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
            showTempNotice('Room dihapus oleh Owner.');
            resetToHome();
            return;
          }

          // Detect newly grabbed chairs to play SFX & clear stale optimistic state
          const prevMap = prevTakenChairIdsRef.current;
          const nextMap = new Map<number, string | null>();
          let anyNewGrab = false;
          for (const chair of nextRoom.chairs) {
            nextMap.set(chair.index, chair.takenByPlayerId);
            const prevOwner = prevMap.get(chair.index) ?? null;
            if (prevOwner === null && chair.takenByPlayerId !== null) {
              anyNewGrab = true;
              if (chair.takenByPlayerId !== activePlayerIdRef.current) {
                setOptimisticChairIndex((curr) => (curr === chair.index ? null : curr));
              }
            }
          }
          prevTakenChairIdsRef.current = nextMap;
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

  // Sync audio playback & exact timestamped stop time
  useEffect(() => {
    if (!room) {
      gameAudio.pause();
      if (stopAudioTimerRef.current !== null) {
        clearTimeout(stopAudioTimerRef.current);
        stopAudioTimerRef.current = null;
      }
      prevPhaseRef.current = null;
      return;
    }

    if (room.track.previewUrl) {
      gameAudio.preload(room.track.previewUrl);
    }

    const prevPhase = prevPhaseRef.current;
    const phase = room.phase;
    prevPhaseRef.current = phase;

    if (stopAudioTimerRef.current !== null) {
      clearTimeout(stopAudioTimerRef.current);
      stopAudioTimerRef.current = null;
    }

    if (phase !== 'GRAB_CHAIRS') {
      setOptimisticChairIndex(null);
    }

    if (phase === 'PLAYING_MUSIC') {
      const now = Date.now();
      const elapsedSinceStart = room.musicStartAt
        ? Math.max(0, (now - room.musicStartAt) / 1000)
        : 0;
      const startOffset = room.trackOffsetSec + elapsedSinceStart;

      // Start song fresh at 0:00 when round 1 begins; otherwise sync live to exact timestamp offset
      if (prevPhase !== 'PLAYING_MUSIC') {
        const targetOffset = room.round === 1 && elapsedSinceStart < 0.8 ? 0 : startOffset;
        gameAudio.playFromOffset(room.track.previewUrl, targetOffset);
      }

      if (room.musicStopAt) {
        const msUntilStop = room.musicStopAt - now;
        if (msUntilStop > 0) {
          stopAudioTimerRef.current = window.setTimeout(() => {
            gameAudio.pause();
          }, msUntilStop);
        } else {
          gameAudio.pause();
        }
      }
    } else if (phase === 'GRAB_CHAIRS') {
      gameAudio.pause();
      if (prevPhase === 'PLAYING_MUSIC') {
        gameAudio.sfxStopBuzzer();
      }
    } else if (phase === 'ROUND_RESULT') {
      gameAudio.pause();
      if (prevPhase !== 'ROUND_RESULT' && room.lastEliminatedIds.length > 0) {
        gameAudio.sfxEliminated();
        setConfettiKey((k) => k + 1);
      }
    } else if (phase === 'FINISHED') {
      gameAudio.pause();
    } else if (phase === 'LOBBY' || phase === 'WAITING_READY') {
      if (audioReady && room.track.previewUrl) {
        gameAudio.playContinuousLoop(room.track.previewUrl);
      }
      if (prevPhase === 'FINISHED' && phase === 'LOBBY') {
        setAudioReady(false);
      }
    } else if (phase === 'ROUND_INTRO') {
      gameAudio.pause();
    }
  }, [room, audioReady]);

  // Host-authoritative game loop timers (runs directly via Firestore, no separate Node server needed!)
  useEffect(() => {
    if (phaseTimerRef.current !== null) {
      clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }

    if (!room || !playerId) {
      clearBotTimers();
      botScheduledKeyRef.current = '';
      return;
    }

    const isHost = room.players.some((p) => p.id === playerId && p.isHost);
    if (!isHost) {
      clearBotTimers();
      return;
    }

    const code = room.code;
    const now = Date.now();

    if (room.phase === 'LOBBY' || room.phase === 'WAITING_READY') {
      clearBotTimers();
      botScheduledKeyRef.current = '';
      const minPlayers = getMinPlayersToStart(room.winnerCount);
      const connected = room.players.filter((p) => p.connected);
      const allReady = connected.every((p) => p.isBot || p.readyAudio);
      if (connected.length >= minPlayers && allReady && room.regEndsAt > 0) {
        const key = `${code}-${room.regEndsAt}-${connected.length}`;
        const msUntilAutoStart = Math.max(200, room.regEndsAt - now);
        phaseTimerRef.current = window.setTimeout(() => {
          if (lobbyAutoStartAttemptedRef.current === key) return;
          lobbyAutoStartAttemptedRef.current = key;
          hostStartMatch(code, false).catch(() => {});
        }, msUntilAutoStart);
      }
      return;
    }

    if (room.phase === 'ROUND_INTRO') {
      clearBotTimers();
      botScheduledKeyRef.current = '';
      const delay = room.roundIntroEndsAt ? Math.max(150, room.roundIntroEndsAt - now) : 1200;
      phaseTimerRef.current = window.setTimeout(() => {
        hostStartMusicPhase(code).catch(() => {});
      }, delay);
      return;
    }

    if (room.phase === 'PLAYING_MUSIC') {
      clearBotTimers();
      botScheduledKeyRef.current = '';
      const delay = room.musicStopAt ? Math.max(100, room.musicStopAt - now) : 4500;
      phaseTimerRef.current = window.setTimeout(() => {
        hostStopMusicAndStartGrab(code).catch(() => {});
      }, delay);
      return;
    }

    if (room.phase === 'GRAB_CHAIRS') {
      const allTaken =
        room.chairs.length > 0 && room.chairs.every((c) => c.takenByPlayerId !== null);
      if (allTaken) {
        clearBotTimers();
        phaseTimerRef.current = window.setTimeout(() => {
          hostResolveRound(code).catch(() => {});
        }, 80);
        return;
      }

      const deadlineDelay = room.grabDeadlineAt ? Math.max(150, room.grabDeadlineAt - now) : 5500;
      phaseTimerRef.current = window.setTimeout(() => {
        hostResolveRound(code).catch(() => {});
      }, deadlineDelay);

      const roundKey = `${code}-r${room.round}`;
      if (botScheduledKeyRef.current !== roundKey) {
        botScheduledKeyRef.current = roundKey;
        clearBotTimers();
        const bots = room.players.filter((p) => p.isBot && p.alive && p.chairIndex === null);
        for (const bot of bots) {
          const botDelay = Math.floor(650 + Math.random() * 1950);
          const tid = window.setTimeout(async () => {
            try {
              const finishedAll = await hostBotPickChair(code, bot.id, bot.name);
              if (finishedAll) {
                await hostResolveRound(code);
              }
            } catch {
              // ignore bot race conflicts
            }
          }, botDelay);
          botTimersRef.current.push(tid);
        }
      }
      return;
    }

    if (room.phase === 'ROUND_RESULT') {
      clearBotTimers();
      botScheduledKeyRef.current = '';
      const delay = room.roundResultEndsAt ? Math.max(200, room.roundResultEndsAt - now) : 2400;
      phaseTimerRef.current = window.setTimeout(() => {
        hostAdvanceOrFinish(code).catch(() => {});
      }, delay);
      return;
    }

    clearBotTimers();
  }, [room, playerId, clearBotTimers]);

  useEffect(() => {
    return () => {
      gameAudio.pause();
      if (unsubRoomRef.current) unsubRoomRef.current();
      if (stopAudioTimerRef.current !== null) clearTimeout(stopAudioTimerRef.current);
      if (phaseTimerRef.current !== null) clearTimeout(phaseTimerRef.current);
      clearBotTimers();
    };
  }, [clearBotTimers]);

  const enterRoom = useCallback(
    (nextRoom: RoomState, pid: string) => {
      const isHostEntering = nextRoom.players.some((p) => p.id === pid && p.isHost);
      prevTakenChairIdsRef.current = new Map(
        nextRoom.chairs.map((c) => [c.index, c.takenByPlayerId])
      );
      setRoom(nextRoom);
      setPlayerId(pid);
      setAudioReady(isHostEntering && gameAudio.isPlaying());
      setOptimisticChairIndex(null);
      setView('ROOM');
      window.history.replaceState({}, '', `/${nextRoom.code}`);
      attachRoomSubscription(nextRoom.code);
    },
    [attachRoomSubscription]
  );

  const handleReadyAudio = useCallback(() => {
    gameAudio.unlock(room?.track.previewUrl || '');
    if (room?.track.previewUrl) {
      gameAudio.playContinuousLoop(room.track.previewUrl);
    }
    setAudioReady(true);
    if (room && playerId) {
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

  const handleAddBot = useCallback(async () => {
    if (!room) return;
    try {
      await addBotInFirestore(room.code);
    } catch (err) {
      showTempNotice(getFriendlyMessage(err, 'Gagal menambah bot.'));
    }
  }, [room, showTempNotice]);

  const handleClearBots = useCallback(async () => {
    if (!room) return;
    try {
      await clearBotsInFirestore(room.code);
    } catch (err) {
      showTempNotice(getFriendlyMessage(err, 'Gagal menghapus bot.'));
    }
  }, [room, showTempNotice]);

  const handleUnlockAudioRetry = useCallback(() => {
    if (!room) return;
    gameAudio.unlock(room.track.previewUrl);
    setAudioReady(true);
    if (playerId) {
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

      const self = room.players.find((p) => p.id === playerId);
      const chair = room.chairs[chairIndex];
      if (!self || !self.alive || self.chairIndex !== null || optimisticChairIndex !== null) {
        return;
      }
      if (!chair || chair.takenByPlayerId !== null) {
        const toastId = Date.now();
        setChairToast({ id: toastId, message: 'KEAMBIL!' });
        window.setTimeout(() => {
          setChairToast((curr) => (curr?.id === toastId ? null : curr));
        }, 900);
        return;
      }

      // Immediately lock seat optimistically for snappy tactile feedback
      setOptimisticChairIndex(chairIndex);
      gameAudio.sfxChairGrab();

      const result = await tapChairTransaction(room.code, playerId, self.name, chairIndex);
      if (result.status === 'TAKEN') {
        const toastId = Date.now();
        setChairToast({ id: toastId, message: `DUDUK DI KURSI #${chairIndex + 1}!` });
        window.setTimeout(() => {
          setChairToast((curr) => (curr?.id === toastId ? null : curr));
        }, 950);
        if (result.allTaken && self.isHost) {
          hostResolveRound(room.code).catch(() => {});
        }
      } else {
        setOptimisticChairIndex((curr) => (curr === chairIndex ? null : curr));
        const toastId = Date.now();
        setChairToast({ id: toastId, message: result.message || 'KEAMBIL!' });
        window.setTimeout(() => {
          setChairToast((curr) => (curr?.id === toastId ? null : curr));
        }, 900);
      }
    },
    [room, playerId, optimisticChairIndex]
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
            onJoinRoomCode={(code) => {
              setSelectedJoinCode(code);
              setView('JOIN');
            }}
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
            onAddBot={handleAddBot}
            onClearBots={handleClearBots}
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
