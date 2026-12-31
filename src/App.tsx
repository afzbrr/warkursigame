import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, RoomPhase, RoomState, ServerMessage } from './shared/types.ts';
import { gameAudio } from './audio/gameAudio.ts';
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

export default function App() {
  const initialInviteCode = useRef(getInitialRoomCodeFromUrl()).current;

  const [view, setView] = useState<ViewMode>(initialInviteCode ? 'JOIN' : 'HOME');
  const [selectedJoinCode, setSelectedJoinCode] = useState<string>(initialInviteCode);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [audioReady, setAudioReady] = useState(false);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);
  const [earlyTapAlert, setEarlyTapAlert] = useState<{ id: number; message: string } | null>(null);
  const [chairToast, setChairToast] = useState<{ id: number; message: string } | null>(null);
  const [optimisticChairIndex, setOptimisticChairIndex] = useState<number | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const [ownerOpen, setOwnerOpen] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const stopAudioTimerRef = useRef<number | null>(null);
  const pingSentAtRef = useRef<number>(0);
  const prevPhaseRef = useRef<RoomPhase | null>(null);
  const activeRoomCodeRef = useRef<string>('');
  const activePlayerIdRef = useRef<string>('');
  const clockOffsetRef = useRef<number>(0);
  const hasPongRef = useRef<boolean>(false);
  const pingIntervalRef = useRef<number | null>(null);

  activeRoomCodeRef.current = room?.code || '';
  activePlayerIdRef.current = playerId;
  clockOffsetRef.current = clockOffsetMs;

  const sendWs = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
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
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingIntervalRef.current !== null) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    hasPongRef.current = false;
    gameAudio.pause();
    setRoom(null);
    setPlayerId('');
    setAudioReady(false);
    setOptimisticChairIndex(null);
    setView('HOME');
    window.history.replaceState({}, '', '/');
  }, []);

  const connectSocket = useCallback(
    (code: string, pid: string) => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'JOIN_ROOM', code, playerId: pid } satisfies ClientMessage));
        pingSentAtRef.current = Date.now();
        ws.send(JSON.stringify({ type: 'PING' } satisfies ClientMessage));
        if (pingIntervalRef.current !== null) {
          clearInterval(pingIntervalRef.current);
        }
        pingIntervalRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            pingSentAtRef.current = Date.now();
            ws.send(JSON.stringify({ type: 'PING' } satisfies ClientMessage));
          }
        }, 8000);
      };

      ws.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === 'PONG') {
          const rtt = Math.max(0, Date.now() - pingSentAtRef.current);
          const estimatedServerNow = msg.serverNow + rtt / 2;
          const nextOffset = estimatedServerNow - Date.now();
          hasPongRef.current = true;
          clockOffsetRef.current = nextOffset;
          setClockOffsetMs(nextOffset);
          return;
        }

        if (msg.type === 'ROOM_DELETED') {
          showTempNotice(msg.message || 'Room di-reset oleh Owner.');
          resetToHome();
          return;
        }

        if (msg.type === 'ERROR') {
          showTempNotice(msg.message);
          return;
        }

        if (msg.type === 'EARLY_TAP') {
          gameAudio.sfxEarlyTap();
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(120);
          }
          const alertId = Date.now();
          setEarlyTapAlert({ id: alertId, message: msg.message });
          window.setTimeout(() => {
            setEarlyTapAlert((curr) => (curr?.id === alertId ? null : curr));
          }, 950);
          return;
        }

        if (msg.type === 'CHAIR_REJECTED') {
          // Roll back optimistic seat if server rejected our tap
          setOptimisticChairIndex((curr) => (curr === msg.chairIndex ? null : curr));
          const toastId = Date.now();
          setChairToast({ id: toastId, message: msg.message });
          window.setTimeout(() => {
            setChairToast((curr) => (curr?.id === toastId ? null : curr));
          }, 900);
          return;
        }

        if (msg.type === 'CHAIR_TAKEN') {
          gameAudio.sfxChairGrab();
          setRoom(msg.room);
          if (msg.playerId === activePlayerIdRef.current) {
            setOptimisticChairIndex(msg.chairIndex);
            const toastId = Date.now();
            setChairToast({ id: toastId, message: `DUDUK DI KURSI #${msg.chairIndex + 1}!` });
            window.setTimeout(() => {
              setChairToast((curr) => (curr?.id === toastId ? null : curr));
            }, 950);
          } else {
            // If someone else beat us to our optimistic chair, clear it immediately
            setOptimisticChairIndex((curr) => (curr === msg.chairIndex ? null : curr));
          }
          return;
        }

        if (
          msg.type === 'ROOM_SYNC' ||
          msg.type === 'PLAYER_JOINED' ||
          msg.type === 'PLAYER_UPDATED' ||
          msg.type === 'ROOM_UPDATED'
        ) {
          if (!hasPongRef.current) {
            const approxOffset = msg.room.serverNow - Date.now();
            clockOffsetRef.current = approxOffset;
            setClockOffsetMs(approxOffset);
          }
          setRoom(msg.room);
          if (msg.type === 'ROOM_SYNC') {
            setPlayerId(msg.playerId);
          }
        }
      };

      ws.onclose = () => {
        if (pingIntervalRef.current !== null) {
          clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = null;
        }
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (activeRoomCodeRef.current === code && activePlayerIdRef.current === pid) {
          reconnectTimerRef.current = window.setTimeout(() => {
            if (activeRoomCodeRef.current === code && activePlayerIdRef.current === pid) {
              connectSocket(code, pid);
            }
          }, 900);
        }
      };
    },
    [showTempNotice, resetToHome]
  );

  // Sync audio playback & exact server-determined stop time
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
      const estimatedServerNow = Date.now() + clockOffsetRef.current;
      const elapsedSinceStart = room.musicStartAt
        ? Math.max(0, (estimatedServerNow - room.musicStartAt) / 1000)
        : 0;
      const startOffset = room.trackOffsetSec + elapsedSinceStart;

      // Start song fresh at 0:00 when round 1 begins; otherwise sync live to exact server offset
      if (prevPhase !== 'PLAYING_MUSIC') {
        const targetOffset = room.round === 1 && elapsedSinceStart < 0.8 ? 0 : startOffset;
        gameAudio.playFromOffset(room.track.previewUrl, targetOffset);
      }

      if (room.musicStopAt) {
        const msUntilStop = room.musicStopAt - estimatedServerNow;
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
      // Keep music playing continuously before START once user unlocked audio
      if (audioReady && room.track.previewUrl) {
        gameAudio.playContinuousLoop(room.track.previewUrl);
      }
      if (prevPhase === 'FINISHED' && phase === 'LOBBY') {
        setAudioReady(false);
      }
    } else if (phase === 'ROUND_INTRO') {
      // Pause lobby music during intro so round 1 starts cleanly from 0:00
      gameAudio.pause();
    }
  }, [room, audioReady]);

  // Immediately re-sync clock & room when player returns from WhatsApp or wakes phone screen
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const code = activeRoomCodeRef.current;
      const pid = activePlayerIdRef.current;
      if (!code || !pid) return;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        pingSentAtRef.current = Date.now();
        ws.send(JSON.stringify({ type: 'PING' } satisfies ClientMessage));
        ws.send(JSON.stringify({ type: 'JOIN_ROOM', code, playerId: pid } satisfies ClientMessage));
      } else {
        connectSocket(code, pid);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [connectSocket]);

  useEffect(() => {
    return () => {
      gameAudio.pause();
      if (wsRef.current) wsRef.current.close();
      if (reconnectTimerRef.current !== null) clearTimeout(reconnectTimerRef.current);
      if (pingIntervalRef.current !== null) clearInterval(pingIntervalRef.current);
      if (stopAudioTimerRef.current !== null) clearTimeout(stopAudioTimerRef.current);
    };
  }, []);

  const enterRoom = useCallback(
    (nextRoom: RoomState, pid: string) => {
      const isHostEntering = nextRoom.players.some((p) => p.id === pid && p.isHost);
      setRoom(nextRoom);
      setPlayerId(pid);
      // Host already unlocked and started looping music when picking the song
      setAudioReady(isHostEntering && gameAudio.isPlaying());
      setOptimisticChairIndex(null);
      setClockOffsetMs(nextRoom.serverNow - Date.now());
      setView('ROOM');
      window.history.replaceState({}, '', `/${nextRoom.code}`);
      connectSocket(nextRoom.code, pid);
    },
    [connectSocket]
  );

  const handleReadyAudio = useCallback(() => {
    // Play selected song in a continuous loop until host hits START and round stops!
    gameAudio.unlock(room?.track.previewUrl || '');
    if (room?.track.previewUrl) {
      gameAudio.playContinuousLoop(room.track.previewUrl);
    }
    setAudioReady(true);
    sendWs({ type: 'READY_AUDIO' });
  }, [room, sendWs]);

  const handleStartGame = useCallback(() => {
    gameAudio.unlock(room?.track.previewUrl || '');
    if (room?.track.previewUrl) {
      gameAudio.playContinuousLoop(room.track.previewUrl);
    }
    setAudioReady(true);
    sendWs({ type: 'START_GAME' });
  }, [room, sendWs]);

  const handleAddBot = useCallback(() => {
    sendWs({ type: 'ADD_BOT' });
  }, [sendWs]);

  const handleClearBots = useCallback(() => {
    sendWs({ type: 'CLEAR_BOTS' });
  }, [sendWs]);

  const handleUnlockAudioRetry = useCallback(() => {
    if (!room) return;
    gameAudio.unlock(room.track.previewUrl);
    setAudioReady(true);
    sendWs({ type: 'READY_AUDIO' });
    if (room.phase === 'PLAYING_MUSIC') {
      const estimatedServerNow = Date.now() + clockOffsetRef.current;
      const elapsedSinceStart = room.musicStartAt
        ? Math.max(0, (estimatedServerNow - room.musicStartAt) / 1000)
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
  }, [room, sendWs, showTempNotice]);

  const handleTapChair = useCallback(
    (chairIndex: number) => {
      if (!room) return;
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
        sendWs({ type: 'TAP_CHAIR', chairIndex });
        return;
      }

      if (room.phase === 'GRAB_CHAIRS') {
        const self = room.players.find((p) => p.id === playerId);
        const chair = room.chairs[chairIndex];
        if (
          self?.alive &&
          self.chairIndex === null &&
          optimisticChairIndex === null &&
          chair &&
          chair.takenByPlayerId === null
        ) {
          // Immediately sit stickman on chosen chair optimistically
          setOptimisticChairIndex(chairIndex);
          gameAudio.sfxChairGrab();
        }
      }

      sendWs({ type: 'TAP_CHAIR', chairIndex });
    },
    [room, playerId, optimisticChairIndex, sendWs]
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
            clockOffsetMs={clockOffsetMs}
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
