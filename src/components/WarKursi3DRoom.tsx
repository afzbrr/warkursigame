import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Copy,
  Check,
  Share2,
  Volume2,
  Play,
  Shield,
  Crown,
  Armchair,
  Eye,
  Users,
  X,
} from 'lucide-react';
import { PUBLIC_APP_URL, type RoomState } from '../shared/types.ts';
import {
  buildChair3D,
  buildStickman3D,
  createContactShadowTexture,
  createNeonSignTexture,
  createStageFloorTexture,
  createStudioOuterFloorTexture,
  detectSoftwareWebGL,
  ScoreboardTextureManager,
  type ChairRig,
  type StickmanRig,
} from '../three/studioSceneHelpers.ts';
import { ConfettiBurst, CreatorSticker, formatCountdown } from './GameAssets.tsx';
import { WinnerOverlay } from './WinnerOverlay.tsx';

function getChairRingRadius(count: number): number {
  if (count <= 2) return 0.92;
  if (count <= 5) return 1.2;
  if (count <= 9) return 1.42;
  if (count <= 14) return 1.75;
  if (count <= 24) return 2.15;
  return 2.48;
}

function applyStickmanPose(
  rig: StickmanRig,
  pose: 'idle' | 'dance' | 'sit' | 'eliminated',
  elapsed: number
): void {
  const t = elapsed + rig.phaseOffset;
  if (pose === 'sit') {
    rig.setEliminated(false);
    rig.bodyGroup.position.y = 0.0;
    rig.leftLeg.rotation.x = -Math.PI * 0.46;
    rig.rightLeg.rotation.x = -Math.PI * 0.46;
    rig.leftArm.rotation.x = -0.35 + Math.sin(t * 2.6) * 0.08;
    rig.rightArm.rotation.x = -0.35 + Math.sin(t * 2.6 + Math.PI) * 0.08;
    rig.leftArm.rotation.z = 0.14;
    rig.rightArm.rotation.z = -0.14;
    rig.headGroup.rotation.z = Math.sin(t * 2.1) * 0.06;
    rig.headGroup.rotation.x = 0.03;
  } else if (pose === 'dance') {
    rig.setEliminated(false);
    const step = Math.sin(t * 9.0);
    rig.bodyGroup.position.y = Math.abs(step) * 0.14;
    rig.leftLeg.rotation.x = step * 0.56;
    rig.rightLeg.rotation.x = -step * 0.56;
    rig.leftArm.rotation.x = -step * 0.72;
    rig.rightArm.rotation.x = step * 0.72;
    rig.leftArm.rotation.z = 0.18 + Math.abs(step) * 0.14;
    rig.rightArm.rotation.z = -(0.18 + Math.abs(step) * 0.14);
    rig.headGroup.rotation.z = Math.sin(t * 4.5) * 0.1;
    rig.headGroup.rotation.x = Math.abs(step) * 0.06;
  } else if (pose === 'eliminated') {
    rig.setEliminated(true);
    rig.bodyGroup.position.y = 0;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = 0.22;
    rig.rightArm.rotation.x = 0.22;
    rig.leftArm.rotation.z = 0.06;
    rig.rightArm.rotation.z = -0.06;
    rig.headGroup.rotation.z = 0.16;
    rig.headGroup.rotation.x = 0.14;
  } else {
    rig.setEliminated(false);
    rig.bodyGroup.position.y = Math.sin(t * 3.0) * 0.03;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = Math.sin(t * 2.2) * 0.12;
    rig.rightArm.rotation.x = -Math.sin(t * 2.2) * 0.12;
    rig.leftArm.rotation.z = 0.1;
    rig.rightArm.rotation.z = -0.1;
    rig.headGroup.rotation.z = Math.sin(t * 1.6) * 0.05;
    rig.headGroup.rotation.x = 0;
  }
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _camLookCurrent = new THREE.Vector3(0, 1.0, -0.5);
const _pointer = new THREE.Vector2();
const _projVec = new THREE.Vector3();

export function WarKursi3DRoom({
  room,
  selfId,
  clockOffsetMs,
  audioReady,
  optimisticChairIndex,
  earlyTapAlert,
  chairToast,
  confettiKey,
  onReadyAudio,
  onStartGame,
  onTapChair,
  onUnlockAudioRetry,
  onLeave,
  onOpenOwner,
}: {
  room: RoomState;
  selfId: string;
  clockOffsetMs: number;
  audioReady: boolean;
  optimisticChairIndex: number | null;
  earlyTapAlert: { id: number; message: string } | null;
  chairToast: { id: number; message: string } | null;
  confettiKey: number;
  onReadyAudio: () => void;
  onStartGame: () => Promise<void> | void;
  onTapChair: (chairIndex: number) => void;
  onUnlockAudioRetry: () => void;
  onLeave: () => void;
  onOpenOwner: () => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showPlayerList, setShowPlayerList] = useState(false);
  const [startingGame, setStartingGame] = useState(false);
  const [localTakenAlert, setLocalTakenAlert] = useState<{ id: number; message: string } | null>(null);

  // Store latest reactive props in refs so the Three.js scene NEVER tears down on state updates
  const roomRef = useRef(room);
  const selfIdRef = useRef(selfId);
  const clockOffsetRef = useRef(clockOffsetMs);
  const optimisticChairRef = useRef(optimisticChairIndex);
  const onTapChairRef = useRef(onTapChair);

  roomRef.current = room;
  selfIdRef.current = selfId;
  clockOffsetRef.current = clockOffsetMs;
  optimisticChairRef.current = optimisticChairIndex;
  onTapChairRef.current = onTapChair;

  const isLobby = room.phase === 'LOBBY' || room.phase === 'WAITING_READY';
  const isGrabPhase = room.phase === 'GRAB_CHAIRS';
  const isMusicPlaying = room.phase === 'PLAYING_MUSIC';
  const isResult = room.phase === 'ROUND_RESULT';
  const isIntro = room.phase === 'ROUND_INTRO';
  const isFinished = room.phase === 'FINISHED';

  const selfPlayer = room.players.find((p) => p.id === selfId);
  const isHost = room.hostId === selfId || Boolean(selfPlayer?.isHost);
  const isMonitorHost = isHost && !selfPlayer;
  const connectedPlayers = useMemo(() => room.players.filter((p) => p.connected), [room.players]);
  const alivePlayers = useMemo(() => room.players.filter((p) => p.alive), [room.players]);
  const emptyChairCount = useMemo(
    () => room.chairs.filter((c) => c.takenByPlayerId === null).length,
    [room.chairs]
  );
  const displayChairCount = isLobby
    ? Math.max(0, room.players.length - 1)
    : Math.max(1, room.chairs.length);

  const isFriendMode =
    room.gameMode === 'FRIEND' || room.prizes.every((p) => !String(p ?? '').trim());
  const shareUrl = `${PUBLIC_APP_URL}/${room.code}`;
  const prizeSummary =
    room.prizes.length <= 1
      ? room.prizes[0] || 'Hadiah Juara 1'
      : room.prizes
          .map((p, i) => `Juara ${i + 1}: ${p || `Hadiah Juara ${i + 1}`}`)
          .join(', ');
  const shareText = [
    'Ayo ikut WAR KURSI GAME!',
    `Room: ${room.roomName || room.hostName} (Maks. ${room.maxPlayers} peserta)`,
    `Mode: ${isFriendMode ? 'Main Sama Temen (Tanpa Hadiah)' : 'Main Berhadiah'}`,
    `Waktu daftar: ${room.regDurationMin} menit`,
    ...(isFriendMode ? [] : [`Hadiah: ${prizeSummary}`]),
    '',
    'Klik link ini untuk langsung masuk:',
    shareUrl,
    '',
    'Cara masuk:',
    '1. Klik link di atas (langsung masuk room, tanpa kode)',
    '2. Ketik nama kamu lalu klik "MASUK RUANGAN!"',
    '(1 perangkat hanya bisa daftar 1 nama)',
  ].join('\n');
  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const roomOwnedSelfChair = room.chairs.find((c) => c.takenByPlayerId === selfId)?.index ?? null;
  const effectiveSelfChair =
    selfPlayer?.chairIndex !== null && selfPlayer?.chairIndex !== undefined
      ? selfPlayer.chairIndex
      : roomOwnedSelfChair !== null
        ? roomOwnedSelfChair
        : isGrabPhase
          ? optimisticChairIndex
          : null;

  const isEliminatedSelf = Boolean(selfPlayer && !selfPlayer.alive && !isLobby && !isFinished);
  const isSafeSelf = Boolean(selfPlayer && selfPlayer.alive && effectiveSelfChair !== null);

  const triggerKeambilToast = (msg = 'KEAMBIL!') => {
    const id = Date.now();
    setLocalTakenAlert({ id, message: msg });
    window.setTimeout(() => {
      setLocalTakenAlert((curr) => (curr?.id === id ? null : curr));
    }, 950);
  };

  const handleCopyLink = async () => {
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
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  // Mount Three.js 3D Studio Scene ONCE (First-Person POV, ZERO character bodies!)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = isSoftwareGl ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 0.8 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const initialW = container.clientWidth || 390;
    const initialH = container.clientHeight || 780;
    renderer.setSize(initialW, initialH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'manipulation';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06163f);
    if (!isSoftwareGl) {
      scene.fog = new THREE.FogExp2(0x06163f, 0.032);
    }

    let envTex: THREE.Texture | null = null;
    if (!isSoftwareGl) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();
    }

    const camera = new THREE.PerspectiveCamera(62, initialW / initialH, 0.1, 60);
    camera.position.set(0, 3.55, 7.25);
    _camLookCurrent.set(0, 0.85, 0);
    camera.lookAt(_camLookCurrent);

    // Procedural textures
    const stageTex = createStageFloorTexture(maxAnisotropy);
    const outerFloorTex = createStudioOuterFloorTexture(maxAnisotropy);
    const shadowTex = createContactShadowTexture();
    const neonTex = createNeonSignTexture(maxAnisotropy);
    const scoreboard = new ScoreboardTextureManager(maxAnisotropy);

    // Studio Lighting
    const hemiLight = new THREE.HemisphereLight(
      0x8cd0ff,
      0x1a2657,
      isSoftwareGl ? 1.55 : 0.95
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4de, isSoftwareGl ? 2.1 : 1.65);
    keyLight.position.set(3.5, 9.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    const d = 5.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    if (!isSoftwareGl) {
      const blueRim = new THREE.PointLight(0x008cff, 22, 18, 1.7);
      blueRim.position.set(-5.8, 4.5, -1.8);
      scene.add(blueRim);

      const redRim = new THREE.PointLight(0xff2436, 22, 18, 1.7);
      redRim.position.set(5.8, 4.5, -1.8);
      scene.add(redRim);
    }

    const centerSpot = new THREE.PointLight(0xffdf40, 14, 14, 1.5);
    centerSpot.position.set(0, 6.0, 0);
    scene.add(centerSpot);

    // Outer studio floor
    const outerFloor = new THREE.Mesh(
      new THREE.CircleGeometry(22, 32),
      new THREE.MeshLambertMaterial({ map: outerFloorTex })
    );
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.28;
    outerFloor.receiveShadow = true;
    scene.add(outerFloor);

    // Raised circular electric-blue & chili-red stage pedestal
    const stageTop = new THREE.Mesh(
      new THREE.CylinderGeometry(3.35, 3.35, 0.26, 36),
      [
        new THREE.MeshLambertMaterial({ color: 0xffd600 }),
        new THREE.MeshLambertMaterial({ map: stageTex }),
        new THREE.MeshBasicMaterial({ color: 0x050814 }),
      ]
    );
    stageTop.position.y = -0.13;
    stageTop.receiveShadow = true;
    scene.add(stageTop);

    const stageBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.55, 3.78, 0.16, 32),
      new THREE.MeshLambertMaterial({ color: 0x071436 })
    );
    stageBase.position.y = -0.26;
    scene.add(stageBase);

    // Perimeter glowing stage bulbs
    const bulbCount = 24;
    const bulbGeo = new THREE.SphereGeometry(0.1, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
    const bulbDummy = new THREE.Object3D();
    const bulbColor = new THREE.Color();
    for (let i = 0; i < bulbCount; i++) {
      const a = (i / bulbCount) * Math.PI * 2;
      bulbDummy.position.set(Math.cos(a) * 3.38, -0.02, Math.sin(a) * 3.38);
      bulbDummy.updateMatrix();
      bulbInst.setMatrixAt(i, bulbDummy.matrix);
      bulbColor.setHex(i % 3 === 0 ? 0xffd600 : i % 3 === 1 ? 0x00b0ff : 0xff2b3b);
      bulbInst.setColorAt(i, bulbColor);
    }
    bulbInst.instanceMatrix.needsUpdate = true;
    if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
    scene.add(bulbInst);

    // Full 360° curved studio backdrop so first-person orbiting NEVER sees empty black void!
    const wallGeo = new THREE.CylinderGeometry(9.6, 9.6, 8.2, 32, 1, true);
    const wallMat = new THREE.MeshLambertMaterial({
      color: 0x0a2159,
      side: THREE.BackSide,
    });
    const backWall = new THREE.Mesh(wallGeo, wallMat);
    backWall.position.set(0, 3.8, 0);
    scene.add(backWall);

    // Neon accent pillars evenly spaced around the 360° studio wall
    const pillarGeo = new THREE.BoxGeometry(0.24, 7.6, 0.24);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const p = new THREE.Mesh(
        pillarGeo,
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x0095ff : 0xff2436 })
      );
      p.position.set(Math.cos(a) * 8.6, 3.6, Math.sin(a) * 8.6);
      p.rotation.y = -a;
      scene.add(p);
    }

    // Neon "WAR KURSI GAME" sign mounted high on the main back wall
    const signPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 1.5),
      new THREE.MeshBasicMaterial({ map: neonTex })
    );
    signPanel.position.set(0, 5.2, -7.8);
    scene.add(signPanel);

    // Dynamic Scoreboard Panel on the back wall
    const scoreboardPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(3.85, 1.42),
      new THREE.MeshBasicMaterial({ map: scoreboard.texture })
    );
    scoreboardPanel.position.set(0, 3.45, -7.72);
    scene.add(scoreboardPanel);

    // Overhead Lighting Truss + Translucent Moving Spotlight Cones
    const truss = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 0.22, 0.22),
      new THREE.MeshLambertMaterial({ color: 0xc2cbd9 })
    );
    truss.position.set(0, 6.2, -1.8);
    scene.add(truss);

    const beamCones: THREE.Mesh[] = [];
    const beamColors = [0x00a6ff, 0xffd600, 0xff2b3b];
    const beamXs = [-3.0, 0, 3.0];
    beamXs.forEach((bx, idx) => {
      const fixture = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.32, 0.38, 10),
        new THREE.MeshLambertMaterial({ color: 0x10182d })
      );
      fixture.position.set(bx, 6.02, -1.8);
      scene.add(fixture);

      const coneGeo = new THREE.ConeGeometry(1.75, 6.1, 10, 1, true);
      coneGeo.translate(0, -3.05, 0);
      const coneMat = new THREE.MeshBasicMaterial({
        color: beamColors[idx],
        transparent: true,
        opacity: isSoftwareGl ? 0.06 : 0.09,
        side: THREE.FrontSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(bx, 5.9, -1.8);
      scene.add(cone);
      beamCones.push(cone);
    });

    // Dynamic actor containers (chairs + character-less floating markers ONLY!)
    const chairsContainer = new THREE.Group();
    const markersContainer = new THREE.Group();
    scene.add(chairsContainer, markersContainer);

    // Continuous 3D falling confetti (blue, red, yellow) during FINISHED
    const confettiCount = isSoftwareGl ? 46 : 92;
    const confettiGeo = new THREE.PlaneGeometry(0.19, 0.11);
    const confettiMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    const confettiInst = new THREE.InstancedMesh(confettiGeo, confettiMat, confettiCount);
    const confettiDummy = new THREE.Object3D();
    const confettiState = Array.from({ length: confettiCount }, (_, i) => {
      const c = new THREE.Color(
        i % 3 === 0 ? 0xffd600 : i % 3 === 1 ? 0x00a2ff : 0xff2436
      );
      confettiInst.setColorAt(i, c);
      return {
        x: (Math.random() - 0.5) * 9.0,
        y: Math.random() * 8.5 + 0.5,
        z: (Math.random() - 0.5) * 6.2 - 0.4,
        vy: 1.05 + Math.random() * 1.45,
        rotSpeedX: 2.2 + Math.random() * 3.5,
        rotSpeedY: 1.8 + Math.random() * 3.2,
        phase: Math.random() * Math.PI * 2,
      };
    });
    if (confettiInst.instanceColor) confettiInst.instanceColor.needsUpdate = true;
    confettiInst.visible = false;
    scene.add(confettiInst);

    let chairRigs: ChairRig[] = [];
    let chairHitProxies: THREE.Mesh[] = [];
    let activeChairCount = 0;
    const markerRigs = new Map<string, StickmanRig>();

    // Cached references updated ONLY when room/players/chairs change (zero GC inside 60fps loop!)
    let lastPlayersRef: RoomState['players'] | null = null;
    let lastChairsRef: RoomState['chairs'] | null = null;
    let lastSelfId = '';
    let cachedChairsByIndex = new Map<number, RoomState['chairs'][number]>();
    let cachedSelfPlayer: RoomState['players'][number] | undefined;
    let cachedSelfRoomChairIdx: number | null = null;
    let cachedAliveCount = 0;

    // Pool & reuse chair rigs across rounds instead of disposing/recreating all geometries every round!
    const rebuildChairsIfNeeded = (count: number) => {
      if (activeChairCount === count && count <= chairRigs.length) return;
      for (let i = chairRigs.length; i < count; i++) {
        const rig = buildChair3D(i, shadowTex);
        chairsContainer.add(rig.group);
        chairRigs.push(rig);
      }

      activeChairCount = count;
      chairHitProxies = [];
      const radius = getChairRingRadius(count);
      for (let i = 0; i < chairRigs.length; i++) {
        const rig = chairRigs[i];
        if (i < count) {
          rig.group.visible = true;
          const angle =
            count === 1 ? -Math.PI / 2 : (i / count) * Math.PI * 2 - Math.PI / 2;
          rig.group.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
          rig.group.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle));
          chairHitProxies.push(rig.hitProxy);
        } else {
          rig.group.visible = false;
          rig.setOwner(null, false);
        }
      }
    };

    const syncMarkerRigs = (players: RoomState['players'], curSelfId: string) => {
      const otherIds = new Set<string>();
      for (let i = 0; i < players.length; i++) {
        if (players[i].id !== curSelfId) otherIds.add(players[i].id);
      }
      for (const [id, rig] of markerRigs.entries()) {
        if (!otherIds.has(id)) {
          markersContainer.remove(rig.group);
          rig.dispose();
          markerRigs.delete(id);
        }
      }
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (p.id === curSelfId) continue; // First-person POV: NEVER render self body!
        if (!markerRigs.has(p.id)) {
          const bodyHex = p.color && p.color.startsWith('#') ? p.color : '#00C2FF';
          const accentHex =
            p.accentColor && p.accentColor.startsWith('#') ? p.accentColor : '#0073B3';
          const rig = buildStickman3D(bodyHex, accentHex, shadowTex, i * 1.15);
          markersContainer.add(rig.group);
          markerRigs.set(p.id, rig);
        }
      }
    };

    // Instant raycaster + 2D screen-space fallback for effortless chair tapping
    const raycaster = new THREE.Raycaster();
    const handlePointerDown = (event: PointerEvent) => {
      const curRoom = roomRef.current;
      if (
        curRoom.phase !== 'GRAB_CHAIRS' &&
        curRoom.phase !== 'PLAYING_MUSIC' &&
        curRoom.phase !== 'ROUND_INTRO'
      ) {
        return;
      }
      if (activeChairCount === 0) return;

      const findChairByIndex = (idx: number) => curRoom.chairs.find((c) => c.index === idx);
      const selfP = curRoom.players.find((p) => p.id === selfIdRef.current);

      // Monitor-only host never interacts with chairs
      if (curRoom.hostId === selfIdRef.current && !selfP) {
        return;
      }

      const ownedChairIdx =
        selfP?.chairIndex !== null && selfP?.chairIndex !== undefined
          ? selfP.chairIndex
          : (curRoom.chairs.find((c) => c.takenByPlayerId === selfIdRef.current)?.index ?? null);

      // Repeated taps (2x, 3x, etc.) while seated or confirming keep player firmly seated — never un-sit or alert!
      if (curRoom.phase === 'GRAB_CHAIRS') {
        event.preventDefault();
        if (!selfP?.alive || ownedChairIdx !== null || optimisticChairRef.current !== null) {
          return;
        }
      }

      const rect = renderer.domElement.getBoundingClientRect();
      const tapX = event.clientX - rect.left;
      const tapY = event.clientY - rect.top;
      _pointer.x = (tapX / rect.width) * 2 - 1;
      _pointer.y = -(tapY / rect.height) * 2 + 1;

      let chosenIdx: number | null = null;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(chairHitProxies, false);
      if (hits.length > 0) {
        if (curRoom.phase === 'GRAB_CHAIRS') {
          // Prefer closest empty chair along the tap ray so a taken chair in front never blocks an empty chair
          let firstEmptyIdx: number | null = null;
          let firstAnyIdx: number | null = null;
          for (const h of hits) {
            const hIdx = h.object.userData.chairIndex;
            if (typeof hIdx !== 'number') continue;
            if (firstAnyIdx === null) firstAnyIdx = hIdx;
            const cData = findChairByIndex(hIdx);
            if (!cData || cData.takenByPlayerId === null) {
              firstEmptyIdx = hIdx;
              break;
            }
          }
          chosenIdx = firstEmptyIdx !== null ? firstEmptyIdx : firstAnyIdx;
        } else {
          const firstIdx = hits[0].object.userData.chairIndex;
          if (typeof firstIdx === 'number') chosenIdx = firstIdx;
        }
      }

      // Generous 2D screen-space fallback (within 78px) preferring empty chairs first
      if (chosenIdx === null) {
        let bestEmptyDistSq = 78 * 78;
        let bestAnyDistSq = 78 * 78;
        let bestEmptyIdx: number | null = null;
        let bestAnyIdx: number | null = null;
        for (let i = 0; i < activeChairCount; i++) {
          _projVec.copy(chairRigs[i].group.position);
          _projVec.y += 0.72;
          _projVec.project(camera);
          const sx = ((_projVec.x + 1) / 2) * rect.width;
          const sy = ((-_projVec.y + 1) / 2) * rect.height;
          const dx = sx - tapX;
          const dy = sy - tapY;
          const distSq = dx * dx + dy * dy;
          if (distSq < bestAnyDistSq) {
            bestAnyDistSq = distSq;
            bestAnyIdx = i;
          }
          const cData = findChairByIndex(i);
          if (distSq < bestEmptyDistSq && (!cData || cData.takenByPlayerId === null)) {
            bestEmptyDistSq = distSq;
            bestEmptyIdx = i;
          }
        }
        chosenIdx = bestEmptyIdx !== null ? bestEmptyIdx : bestAnyIdx;
      }

      if (chosenIdx !== null) {
        const chairData = findChairByIndex(chosenIdx);
        if (curRoom.phase === 'GRAB_CHAIRS') {
          if (chairData && chairData.takenByPlayerId !== null && chairData.takenByPlayerId !== selfIdRef.current) {
            triggerKeambilToast('KEAMBIL!');
            return;
          }
          if (selfP?.alive && chairData && chairData.takenByPlayerId === null) {
            optimisticChairRef.current = chosenIdx;
            chairRigs[chosenIdx]?.setState('blue');
            chairRigs[chosenIdx]?.setOwner(selfP.name, true);
          }
        }
        onTapChairRef.current(chosenIdx);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 390;
      const h = container.clientHeight || 780;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation Loop
    let frameId = 0;
    let disposed = false;
    let orbitAngle = Math.PI / 2;
    let lastTime = performance.now() * 0.001;
    const startTime = lastTime;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 38);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 38);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    function tick() {
      if (disposed) return;
      const nowSec = performance.now() * 0.001;
      const dt = Math.min(0.05, Math.max(0.001, nowSec - lastTime));
      lastTime = nowSec;
      const elapsed = nowSec - startTime;

      const curRoom = roomRef.current;
      const curSelfId = selfIdRef.current;
      const curOptChair = optimisticChairRef.current;
      const curLobby = curRoom.phase === 'LOBBY' || curRoom.phase === 'WAITING_READY';
      const curMusic = curRoom.phase === 'PLAYING_MUSIC';
      const curGrab = curRoom.phase === 'GRAB_CHAIRS';
      const curFinished = curRoom.phase === 'FINISHED';

      const curPlayers = curRoom.players;
      const curChairs = curRoom.chairs;

      // Refresh cached lookup maps ONLY when players/chairs/selfId references actually change
      if (curPlayers !== lastPlayersRef || curSelfId !== lastSelfId) {
        lastPlayersRef = curPlayers;
        cachedAliveCount = 0;
        cachedSelfPlayer = undefined;
        for (let i = 0; i < curPlayers.length; i++) {
          const p = curPlayers[i];
          if (p.alive) cachedAliveCount++;
          if (p.id === curSelfId) cachedSelfPlayer = p;
        }
        syncMarkerRigs(curPlayers, curSelfId);
      }
      if (curChairs !== lastChairsRef || curSelfId !== lastSelfId) {
        lastChairsRef = curChairs;
        cachedChairsByIndex = new Map();
        cachedSelfRoomChairIdx = null;
        for (let i = 0; i < curChairs.length; i++) {
          const ch = curChairs[i];
          cachedChairsByIndex.set(ch.index, ch);
          if (ch.takenByPlayerId === curSelfId) cachedSelfRoomChairIdx = ch.index;
        }
      }
      lastSelfId = curSelfId;

      const curAliveCount = cachedAliveCount;
      const selfPlayerObj = cachedSelfPlayer;
      const selfRoomChairIdx = cachedSelfRoomChairIdx;
      const isCurMonitorHost = curRoom.hostId === curSelfId && !selfPlayerObj;

      // Sync chairs (keep them in dimly lit background during FINISHED for continuity)
      const targetChairCount = curLobby
        ? Math.max(0, curPlayers.length - 1)
        : Math.max(1, curChairs.length);
      rebuildChairsIfNeeded(targetChairCount);

      // Update back-wall scoreboard
      if (curFinished) {
        scoreboard.update('HASIL AKHIR', 'PEMENANG!', '#FFD600', '#3D0008');
      } else if (curLobby) {
        const remMs = Math.max(0, curRoom.regEndsAt - (Date.now() + clockOffsetRef.current));
        const urgent = !curRoom.registrationClosed && remMs > 0 && remMs <= 15000;
        scoreboard.update(
          curRoom.registrationClosed ? 'PENDAFTARAN' : 'WAKTU DAFTAR',
          curRoom.registrationClosed ? 'TUTUP' : formatCountdown(remMs),
          urgent ? '#FF2436' : '#FFD600',
          urgent ? '#3D0008' : '#071B4A'
        );
      } else if (curGrab) {
        scoreboard.update('MUSIK BERHENTI', 'REBUTAN!', '#FFD600', '#8F000B');
      } else if (curRoom.isWinnerZone) {
        scoreboard.update('ZONA JUARA', `FINAL ${curRoom.round}`, '#FFD600', '#0A2566');
      } else {
        scoreboard.update(
          `SISA ${curAliveCount} PEMAIN`,
          `RONDE ${curRoom.round}`,
          '#19A0FF',
          '#071B4A'
        );
      }

      // Dim room slightly when FINISHED while spotlights keep moving
      const targetHemi = curFinished ? 0.45 : isSoftwareGl ? 1.55 : 0.95;
      const targetKey = curFinished ? 0.65 : isSoftwareGl ? 2.1 : 1.65;
      hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, targetHemi, 3.5, dt);
      keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, targetKey, 3.5, dt);

      for (let idx = 0; idx < beamCones.length; idx++) {
        const cone = beamCones[idx];
        const mat = cone.material as THREE.MeshBasicMaterial;
        const swaySpeed = curMusic ? 2.4 : curFinished ? 1.1 : 0.75;
        cone.rotation.z = Math.sin(elapsed * swaySpeed + idx * 1.9) * (curGrab ? 0.14 : 0.36);
        cone.rotation.x = Math.cos(elapsed * (swaySpeed * 0.7) + idx) * 0.12;
        mat.opacity = curGrab ? 0.16 : curFinished ? 0.15 : curMusic ? 0.12 : isSoftwareGl ? 0.06 : 0.09;
        mat.color.setHex(curGrab ? 0xffd600 : beamColors[idx]);
      }

      centerSpot.color.setHex(curFinished || curGrab ? 0xffd600 : curMusic ? 0xffffff : 0xffe680);
      centerSpot.intensity = curFinished
        ? 22 + Math.sin(elapsed * 5) * 5
        : curGrab
          ? 24 + Math.sin(elapsed * 14) * 8
          : 14;

      // Continuous 3D falling confetti (blue, red, yellow) during FINISHED
      confettiInst.visible = curFinished;
      if (curFinished) {
        for (let i = 0; i < confettiCount; i++) {
          const c = confettiState[i];
          c.y -= c.vy * dt;
          c.x += Math.sin(elapsed * 1.8 + c.phase) * 0.45 * dt;
          if (c.y < -0.2) {
            c.y = 7.8 + Math.random() * 1.5;
            c.x = (Math.random() - 0.5) * 8.4;
          }
          confettiDummy.position.set(c.x, c.y, c.z);
          confettiDummy.rotation.set(
            elapsed * c.rotSpeedX + c.phase,
            elapsed * c.rotSpeedY,
            Math.sin(elapsed * 2 + c.phase) * 0.8
          );
          confettiDummy.updateMatrix();
          confettiInst.setMatrixAt(i, confettiDummy.matrix);
        }
        confettiInst.instanceMatrix.needsUpdate = true;
      }

      // Update visible pooled chair colors (O(1) map lookup, zero allocation!)
      for (let idx = 0; idx < activeChairCount; idx++) {
        const cRig = chairRigs[idx];
        const chairData = cachedChairsByIndex.get(idx);
        const isOptMine =
          curGrab &&
          chairData &&
          chairData.takenByPlayerId === null &&
          curOptChair === idx &&
          Boolean(selfPlayerObj?.alive);

        const takenById = chairData?.takenByPlayerId ?? (isOptMine ? curSelfId : null);
        const isTaken = !curLobby && !curFinished && takenById !== null;

        if (isTaken) {
          cRig.setState('blue');
          // Keep backrest owner tag for self chair (where avatar is hidden in POV); other seated avatars show their own name tag above head!
          if (takenById === curSelfId) {
            cRig.setOwner(chairData?.takenByName || selfPlayerObj?.name || 'KAMU', true);
          } else {
            cRig.setOwner(null, false);
          }
          cRig.group.scale.setScalar(THREE.MathUtils.damp(cRig.group.scale.x, 1.0, 12, dt));
        } else if (curGrab) {
          cRig.setState('yellow');
          cRig.setOwner(null, false);
          const pulse = 1.08 + Math.sin(elapsed * 12 + idx) * 0.08;
          cRig.group.scale.setScalar(pulse);
          cRig.glowRing.rotation.z += dt * 2.5;
        } else {
          cRig.setState('red');
          cRig.setOwner(null, false);
          cRig.group.scale.setScalar(THREE.MathUtils.damp(cRig.group.scale.x, 1.0, 10, dt));
        }
      }

      // Advance camera & markers orbit angle ONLY while music is playing (abrupt freeze on GRAB_CHAIRS!)
      if (curMusic) {
        orbitAngle += dt * 1.15;
      }

      const chairRingRadius = getChairRingRadius(targetChairCount);
      const baseMarkerOrbitR =
        targetChairCount === 0 ? 1.45 : Math.min(2.98, Math.max(2.1, chairRingRadius + 0.85));
      const activeCount = curLobby ? Math.max(1, curPlayers.length) : Math.max(1, curAliveCount);
      const useTwoRings = activeCount > 14;
      let aliveCursor = 0;

      for (let i = 0; i < curPlayers.length; i++) {
        const p = curPlayers[i];
        const myAliveIdx = p.alive ? aliveCursor++ : 0;
        if (p.id === curSelfId) continue;
        const rig = markerRigs.get(p.id);
        if (!rig) continue;

        if (curFinished) {
          rig.group.visible = false;
          continue;
        }

        const sittingChairIdx = !curLobby && p.alive ? p.chairIndex : null;
        if (sittingChairIdx !== null && chairRigs[sittingChairIdx]?.group.visible) {
          // Seat the player's actual 3D avatar right on top of their blue chair!
          const ch = chairRigs[sittingChairIdx].group;
          const outX = Math.sin(ch.rotation.y);
          const outZ = Math.cos(ch.rotation.y);
          rig.group.visible = true;
          rig.group.position.x = THREE.MathUtils.damp(
            rig.group.position.x,
            ch.position.x + outX * 0.08,
            14,
            dt
          );
          rig.group.position.z = THREE.MathUtils.damp(
            rig.group.position.z,
            ch.position.z + outZ * 0.08,
            14,
            dt
          );
          rig.group.position.y = 0;
          rig.group.rotation.y = ch.rotation.y;
          applyStickmanPose(rig, 'sit', elapsed);
          rig.setLabel(p.name, 'AMAN', '#00C853', false);
          continue;
        }

        rig.group.visible = true;
        rig.setLabel(p.name, null, '#00C853', false);

        if (!curLobby && !p.alive) {
          const ang = (i / Math.max(1, curPlayers.length)) * Math.PI * 2;
          const tx = Math.cos(ang) * 3.85;
          const tz = Math.sin(ang) * 3.85;
          rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, tx, 6, dt);
          rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, tz, 6, dt);
          rig.group.position.y = -0.24;
          rig.group.rotation.y = Math.atan2(-tx, -tz);
          applyStickmanPose(rig, 'eliminated', elapsed);
        } else {
          const slotIdx = curLobby ? i : myAliveIdx;
          const ringIdx = useTwoRings ? slotIdx % 2 : 0;
          const ringCount = useTwoRings
            ? ringIdx === 0
              ? Math.ceil(activeCount / 2)
              : Math.floor(activeCount / 2)
            : activeCount;
          const ringSlot = useTwoRings ? Math.floor(slotIdx / 2) : slotIdx;
          const ringR = useTwoRings
            ? ringIdx === 0
              ? Math.min(2.25, baseMarkerOrbitR - 0.35)
              : Math.min(3.02, baseMarkerOrbitR + 0.32)
            : baseMarkerOrbitR;
          const stagger = useTwoRings && ringIdx === 1 ? Math.PI / Math.max(1, ringCount) : 0;
          const ang =
            Math.PI / 2 +
            (ringSlot / Math.max(1, ringCount)) * Math.PI * 2 +
            stagger +
            (curLobby ? 0 : orbitAngle);
          const targetX = Math.cos(ang) * ringR;
          const targetZ = Math.sin(ang) * ringR;
          rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, targetX, curMusic ? 12 : 8, dt);
          rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, targetZ, curMusic ? 12 : 8, dt);
          rig.group.position.y = 0;

          if (curMusic) {
            // Face forward along circular dance orbit!
            rig.group.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang));
            applyStickmanPose(rig, 'dance', elapsed);
          } else {
            // Face center chairs in lobby / grab phase
            rig.group.rotation.y = Math.atan2(-rig.group.position.x, -rig.group.position.z);
            applyStickmanPose(rig, 'idle', elapsed);
          }
        }
      }

      // =========================================================================
      // FIRST-PERSON POV / HOST MONITOR CAMERA CHOREOGRAPHY
      // =========================================================================
      const selfChairIdx =
        !curLobby && !curFinished && selfPlayerObj?.alive
          ? selfPlayerObj.chairIndex !== null
            ? selfPlayerObj.chairIndex
            : selfRoomChairIdx !== null
              ? selfRoomChairIdx
              : curGrab
                ? curOptChair
                : null
          : null;

      let posLambda = 4.2;
      let lookLambda = 5.0;

      if (curFinished) {
        const pan = elapsed * 0.25;
        _camTargetPos.set(Math.sin(pan) * 2.4, 3.65, Math.cos(pan) * 7.2);
        _camLookTarget.set(0, 1.0, 0);
        posLambda = 2.4;
      } else if (curLobby) {
        _camTargetPos.set(Math.sin(elapsed * 0.3) * 0.55, 3.45, targetChairCount === 0 ? 7.3 : 7.15);
        _camLookTarget.set(0, 1.0, -1.2);
      } else if (isCurMonitorHost) {
        // Elevated wide broadcast overview so room creator can monitor all players & chairs
        const pan = elapsed * 0.16;
        _camTargetPos.set(Math.sin(pan) * 2.8, 4.75, Math.cos(pan) * 7.35);
        _camLookTarget.set(0, 0.6, 0);
        posLambda = 2.8;
        lookLambda = 3.6;
      } else if (selfPlayerObj && !selfPlayerObj.alive) {
        _camTargetPos.set(Math.sin(elapsed * 0.18) * 1.4, 3.5, 7.25);
        _camLookTarget.set(0, 0.85, 0);
        posLambda = 3.0;
      } else if (selfChairIdx !== null && chairRigs[selfChairIdx]?.group.visible) {
        const ch = chairRigs[selfChairIdx].group;
        const outX = Math.sin(ch.rotation.y);
        const outZ = Math.cos(ch.rotation.y);
        _camTargetPos.set(ch.position.x + outX * 0.15, 1.46, ch.position.z + outZ * 0.15);
        _camLookTarget.set(ch.position.x + outX * 4.5, 1.15, ch.position.z + outZ * 4.5);
        posLambda = 9.5;
        lookLambda = 9.0;
      } else if (curGrab) {
        const r = Math.min(7.4, chairRingRadius + 6.0);
        _camTargetPos.set(Math.cos(orbitAngle) * r, 4.05, Math.sin(orbitAngle) * r);
        _camLookTarget.set(0, 0.6, 0);
        posLambda = 14.0;
        lookLambda = 12.0;
      } else {
        const r = Math.min(7.4, chairRingRadius + 6.05);
        const bob = curMusic ? Math.abs(Math.sin(elapsed * 6.0)) * 0.1 : 0;
        _camTargetPos.set(Math.cos(orbitAngle) * r, 3.65 + bob, Math.sin(orbitAngle) * r);
        _camLookTarget.set(0, 0.72, 0);
        posLambda = curMusic ? 10.0 : 4.2;
      }

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, posLambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, posLambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, posLambda, dt);
      _camLookCurrent.x = THREE.MathUtils.damp(_camLookCurrent.x, _camLookTarget.x, lookLambda, dt);
      _camLookCurrent.y = THREE.MathUtils.damp(_camLookCurrent.y, _camLookTarget.y, lookLambda, dt);
      _camLookCurrent.z = THREE.MathUtils.damp(_camLookCurrent.z, _camLookTarget.z, lookLambda, dt);
      camera.lookAt(_camLookCurrent);

      if (disposed || document.hidden) return;
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (document.hidden) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      } else {
        lastTime = performance.now() * 0.001;
        tick();
      }
    };
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    const handleContextRestored = () => {
      if (!disposed && !document.hidden) {
        lastTime = performance.now() * 0.001;
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      for (const rig of markerRigs.values()) rig.dispose();
      markerRigs.clear();
      for (const cRig of chairRigs) cRig.dispose();
      chairRigs = [];
      confettiGeo.dispose();
      confettiMat.dispose();
      scoreboard.dispose();
      stageTex.dispose();
      outerFloorTex.dispose();
      shadowTex.dispose();
      neonTex.dispose();
      envTex?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const activeToast = localTakenAlert || chairToast;

  return (
    <div
      className={`h-dvh w-full relative overflow-hidden select-none ${
        earlyTapAlert ? 'animate-shake' : ''
      }`}
    >
      {/* Full-Screen 3D Studio WebGL Canvas (darkened & slightly blurred behind WinnerOverlay; greyed when eliminated!) */}
      <div
        ref={mountRef}
        className={`absolute inset-0 z-0 transition-[filter] duration-500 ${
          isFinished
            ? 'blur-[2.5px] brightness-[0.65] saturate-[0.95]'
            : isEliminatedSelf
              ? 'grayscale-[0.72] brightness-[0.86]'
              : ''
        }`}
      />

      {/* Subtle dark veil when FINISHED so floating winner rows pop cleanly */}
      {isFinished && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-[#030b24]/52" aria-hidden="true" />
      )}

      {/* Confetti burst overlay on round elimination */}
      <ConfettiBurst active={confettiKey > 0 && !isFinished} burstKey={confettiKey} />

      {/* =====================================================================
          OVERLAYS: FINISHED WINNER LIST, LOBBY, OR ACTIVE FIRST-PERSON GAME
         ===================================================================== */}
      {isFinished ? (
        <WinnerOverlay
          room={room}
          selfId={selfId}
          onLeave={onLeave}
          onOpenOwner={onOpenOwner}
        />
      ) : isLobby ? (
        <>
          {/* Top-Left: Room Name + Code + compact Copy & WA buttons + Daftar Peserta */}
          <div className="absolute top-3 left-2.5 z-30 flex flex-col items-start gap-1.5 -rotate-2">
            <div className="sticker-tag bg-[#0C2359] text-white px-2.5 py-1 rounded-lg text-[11px] max-w-[185px]">
              <span className="truncate">{room.roomName || room.code}</span>
            </div>
            <div className="text-[9px] font-mono font-black text-[#FFD600] text-outline-dark px-1 -mt-1">
              {room.code}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopyLink}
                className="btn-chunky btn-chunky-blue px-2 min-h-[30px] text-[10px] rounded-lg"
              >
                {copiedLink ? <Check size={12} strokeWidth={3} /> : <Copy size={12} strokeWidth={3} />}
                <span>{copiedLink ? 'DISALIN' : 'SALIN LINK'}</span>
              </button>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-chunky btn-chunky-green px-2 min-h-[30px] text-[10px] rounded-lg no-underline"
              >
                <Share2 size={12} strokeWidth={3} />
                <span>WA</span>
              </a>
            </div>
            <button
              type="button"
              onClick={() => setShowPlayerList((v) => !v)}
              className="btn-chunky btn-chunky-yellow px-2.5 min-h-[28px] text-[10px] rounded-lg tabular-nums rotate-1"
            >
              <Users size={12} strokeWidth={3} />
              <span>DAFTAR PESERTA ({room.players.length}/{room.maxPlayers})</span>
            </button>
            <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1 max-w-[180px]">
              {room.players.slice(0, 8).map((p) => (
                <span
                  key={p.id}
                  onClick={() => setShowPlayerList(true)}
                  className="pointer-events-auto cursor-pointer shrink-0 flex items-center gap-1 bg-[#081D52]/90 border border-[#050814] rounded-md px-1.5 py-0.5 text-[9px] font-bold text-white shadow-[2px_2px_0_#050814]"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="truncate max-w-[54px]">{p.name}</span>
                </span>
              ))}
              {room.players.length > 8 && (
                <span
                  onClick={() => setShowPlayerList(true)}
                  className="pointer-events-auto cursor-pointer shrink-0 bg-[#0070FF] border border-[#050814] rounded-md px-1.5 py-0.5 text-[9px] font-black text-white shadow-[2px_2px_0_#050814]"
                >
                  +{room.players.length - 8}
                </span>
              )}
            </div>
          </div>

          {/* Top-Right: Spinning vinyl + song + prize + Owner */}
          <div className="absolute top-3 right-2.5 z-30 flex flex-col items-end gap-1.5 max-w-[195px]">
            <div className="flex items-center gap-1.5 bg-[#081D52]/90 border-2 border-[#050814] rounded-full pr-2.5 pl-1 py-1 shadow-[3px_3px_0_#050814] rotate-1">
              <div className="relative w-8 h-8 rounded-full border-2 border-[#050814] bg-[#101420] shrink-0 overflow-hidden vinyl-spin flex items-center justify-center">
                {room.track.artworkUrl ? (
                  <img
                    src={room.track.artworkUrl}
                    alt={room.track.trackName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[#E60012]" />
                )}
                <div className="absolute w-2 h-2 rounded-full bg-[#050814] border border-white/60" />
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-[10px] font-extrabold text-white truncate max-w-[115px]">
                  {room.track.trackName}
                </div>
                <div className="text-[9px] font-semibold text-[#FFD600] truncate max-w-[115px]">
                  {room.track.artistName}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {isFriendMode ? (
                <div className="sticker-tag bg-[#0070FF] text-white px-2 py-0.5 rounded-md text-[9px] rotate-1 max-w-[155px]">
                  <span className="truncate">MAIN SAMA TEMEN</span>
                </div>
              ) : (
                <div className="sticker-tag bg-[#E60012] text-white px-2 py-0.5 rounded-md text-[9px] rotate-1 max-w-[155px]">
                  <span className="truncate">HADIAH #1: {room.prizes[0] || 'Juara 1'}</span>
                </div>
              )}
              <button
                type="button"
                onClick={onReadyAudio}
                className={`btn-chunky rounded-lg min-w-[30px] min-h-[30px] px-0 ${
                  audioReady ? 'btn-chunky-green' : 'btn-chunky-yellow'
                }`}
                aria-label={audioReady ? 'Suara aktif' : 'Nyalakan suara'}
                title={audioReady ? 'Suara aktif' : 'Nyalakan suara'}
              >
                <Volume2 size={13} strokeWidth={3} />
              </button>
              <button
                type="button"
                onClick={onOpenOwner}
                className="btn-chunky btn-chunky-dark min-w-[30px] min-h-[30px] px-0 rounded-lg"
                aria-label="Panel Owner"
              >
                <Shield size={12} strokeWidth={3} />
              </button>
            </div>
          </div>

          {/* Floating Daftar Peserta popover */}
          {showPlayerList && (
            <div className="absolute top-[142px] left-2.5 z-40 w-[235px] max-h-[230px] flex flex-col bg-[#071B4A] border-[3px] border-[#050814] rounded-2xl shadow-[5px_5px_0_#050814] p-2.5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-poster text-[12px] text-[#FFD600] tracking-wide">
                  DAFTAR PESERTA ({room.players.length}/{room.maxPlayers})
                </span>
                <button
                  type="button"
                  onClick={() => setShowPlayerList(false)}
                  className="bg-[#E60012] border-2 border-[#050814] text-white rounded-md w-6 h-6 flex items-center justify-center cursor-pointer"
                  aria-label="Tutup daftar peserta"
                >
                  <X size={12} strokeWidth={3.5} />
                </button>
              </div>
              <div className="overflow-y-auto no-scrollbar flex flex-col gap-1.5 pr-0.5">
                {room.players.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-1.5 bg-[#0C2766] border-2 border-[#050814] rounded-lg px-2 py-1"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full border border-[#050814] shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="text-[11px] font-bold text-white truncate">
                        {idx + 1}. {p.name}
                      </span>
                      {p.isHost && (
                        <Crown size={11} className="text-[#FFD600] shrink-0" strokeWidth={3} />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Waiting notice when fewer players than winnerCount + 1 */}
          {connectedPlayers.length < Math.max(2, room.winnerCount + 1) && (
            <div className="pointer-events-none absolute top-[50%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1.5 w-[88%] max-w-[330px]">
              <div className="font-poster text-[16px] leading-snug text-[#050814] bg-[#FFD600] border-[3px] border-[#050814] rounded-2xl px-4 py-2 shadow-[4px_4px_0_#050814] text-center">
                {`Pemain kurang, butuh minimal ${Math.max(2, room.winnerCount + 1)} pemain untuk ${room.winnerCount} pemenang`}
              </div>
            </div>
          )}

          {/* Floating Bottom Controls */}
          <div className="absolute bottom-2.5 inset-x-3 z-30 flex flex-col items-center gap-2 pointer-events-none">
            {isHost ? (
              connectedPlayers.length >= Math.max(2, room.winnerCount + 1) ? (
                <div className="w-full max-w-[340px] flex items-center gap-2 pointer-events-auto">
                  <button
                    type="button"
                    disabled={startingGame}
                    onClick={async () => {
                      if (startingGame) return;
                      setStartingGame(true);
                      try {
                        await onStartGame();
                      } finally {
                        setStartingGame(false);
                      }
                    }}
                    className="btn-chunky btn-chunky-red w-full min-h-[52px] text-[19px] px-3 rotate-[0.5deg] disabled:opacity-75"
                  >
                    <Play size={20} strokeWidth={3.5} />
                    <span>
                      {startingGame
                        ? 'MEMULAI...'
                        : room.players.length >= room.maxPlayers
                          ? 'START · ROOM PENUH'
                          : 'START'}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="sticker-tag bg-[#081D52]/95 text-[#FFD600] w-full max-w-[340px] min-h-[44px] rounded-xl text-[12px] px-3 text-center tabular-nums">
                  {`Host · Butuh ${Math.max(2, room.winnerCount + 1) - connectedPlayers.length} pemain lagi untuk START`}
                </div>
              )
            ) : connectedPlayers.length >= Math.max(2, room.winnerCount + 1) ? (
              <div className="sticker-tag bg-[#081D52]/95 text-[#FFD600] w-full max-w-[340px] min-h-[44px] rounded-xl text-[12px] px-3 text-center">
                {room.players.length >= room.maxPlayers
                  ? 'Room penuh · menunggu host mulai game'
                  : 'Menunggu host memulai game...'}
              </div>
            ) : null}

            <div className="w-full flex items-center justify-between px-1">
              <span className="text-[10px] font-bold text-white/95 text-outline-dark tabular-nums">
                {room.players.length}/{room.maxPlayers} peserta · {displayChairCount} kursi
              </span>
              <button
                type="button"
                onClick={onLeave}
                className="pointer-events-auto text-[11px] font-bold text-white/90 hover:text-[#FFD600] underline bg-transparent border-0 cursor-pointer text-outline-dark"
              >
                Keluar dari room
              </button>
            </div>

            <CreatorSticker className="py-0.5 pointer-events-none" />
          </div>
        </>
      ) : (
        /* ACTIVE FIRST-PERSON GAME FLOATING STICKERS */
        <>
          <div className="absolute top-3 left-2.5 z-30 flex flex-col items-start gap-1.5">
            <div
              className={`pointer-events-none sticker-tag px-2.5 py-1 rounded-lg text-[11px] -rotate-2 ${
                room.isWinnerZone ? 'bg-[#FFD600] text-[#050814]' : 'bg-[#E60012] text-white'
              }`}
            >
              {room.isWinnerZone && <Crown size={12} strokeWidth={3} />}
              <span>{room.isWinnerZone ? `FINAL R${room.round}` : `RONDE ${room.round}`}</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="pointer-events-none sticker-tag bg-[#FFD600] text-[#050814] px-2 py-0.5 rounded-md text-[10px] rotate-1 tabular-nums">
                <Armchair size={11} strokeWidth={3} />
                {displayChairCount}
              </span>
              <button
                type="button"
                onClick={() => setShowPlayerList((v) => !v)}
                className="btn-chunky btn-chunky-blue px-2 min-h-[24px] rounded-md text-[10px] -rotate-1 tabular-nums"
              >
                <Users size={11} strokeWidth={3} />
                <span>SISA {alivePlayers.length}</span>
              </button>
            </div>
          </div>

          {showPlayerList && (
            <div className="absolute top-[74px] left-2.5 z-40 w-[225px] max-h-[220px] flex flex-col bg-[#071B4A] border-[3px] border-[#050814] rounded-2xl shadow-[5px_5px_0_#050814] p-2.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-poster text-[11px] text-[#FFD600] tracking-wide">
                  DAFTAR PESERTA ({room.players.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowPlayerList(false)}
                  className="bg-[#E60012] border-2 border-[#050814] text-white rounded-md w-6 h-6 flex items-center justify-center cursor-pointer"
                  aria-label="Tutup daftar peserta"
                >
                  <X size={12} strokeWidth={3.5} />
                </button>
              </div>
              <div className="overflow-y-auto no-scrollbar flex flex-col gap-1">
                {room.players.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-1.5 bg-[#0C2766] border-2 border-[#050814] rounded-lg px-2 py-1"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-[#050814] shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="text-[11px] font-bold text-white truncate">
                        {idx + 1}. {p.name}
                      </span>
                    </div>
                    <span
                      className={`text-[9px] font-black px-1.5 py-0.5 rounded border border-[#050814] shrink-0 ${
                        !p.alive
                          ? 'bg-[#4B5565] text-white'
                          : p.chairIndex !== null
                            ? 'bg-[#00C853] text-[#051C0D]'
                            : 'bg-[#FFD600] text-[#050814]'
                      }`}
                    >
                      {!p.alive ? 'GUGUR' : p.chairIndex !== null ? `K#${p.chairIndex + 1}` : 'MAIN'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Top-Right vinyl + audio refresh */}
          <div className="absolute top-3 right-2.5 z-30 flex items-center gap-1.5">
            <div className="flex items-center gap-1.5 bg-[#081D52]/90 border-2 border-[#050814] rounded-full pr-2 pl-1 py-1 shadow-[3px_3px_0_#050814]">
              <div
                className={`relative w-7 h-7 rounded-full border-2 border-[#050814] bg-[#101420] shrink-0 overflow-hidden flex items-center justify-center ${
                  isMusicPlaying ? 'vinyl-spin' : 'vinyl-paused'
                }`}
              >
                {room.track.artworkUrl ? (
                  <img
                    src={room.track.artworkUrl}
                    alt={room.track.trackName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[#E60012]" />
                )}
              </div>
              <span className="text-[9px] font-bold text-white truncate max-w-[78px]">
                {room.track.trackName}
              </span>
            </div>
            <button
              type="button"
              onClick={onUnlockAudioRetry}
              className={`btn-chunky rounded-lg ${
                audioReady
                  ? 'btn-chunky-blue min-w-[34px] min-h-[34px] px-0'
                  : 'btn-chunky-yellow min-h-[34px] px-2 text-[10px] animate-pulse'
              }`}
              aria-label="Nyalakan Suara"
            >
              <Volume2 size={14} strokeWidth={3} />
              {!audioReady && <span>SUARA!</span>}
            </button>
          </div>

          {/* Dramatic Game Callouts */}
          {isGrabPhase && (
            <div
              key={`grab-${room.round}`}
              className="pointer-events-none absolute top-[20%] left-1/2 -translate-x-1/2 z-40 animate-rebutan"
            >
              <div
                className="font-poster text-[42px] leading-none text-[#FFD600] -rotate-3 whitespace-nowrap"
                style={{
                  WebkitTextStroke: '3px #050814',
                  paintOrder: 'stroke fill',
                  textShadow: '3px 3px 0 #050814, 6px 6px 0 #E60012',
                }}
              >
                REBUTAN!
              </div>
            </div>
          )}

          {isIntro && (
            <div className="pointer-events-none absolute top-[22%] left-1/2 -translate-x-1/2 z-40 animate-rebutan">
              <div className="sticker-tag bg-[#FFD600] text-[#050814] text-[18px] px-4 py-1.5 rounded-xl -rotate-2">
                {room.isWinnerZone ? 'ZONA PEMENANG!' : `RONDE ${room.round}!`}
              </div>
            </div>
          )}

          {earlyTapAlert && (
            <div
              key={earlyTapAlert.id}
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 animate-pop-toast"
            >
              <div
                className="font-poster text-[46px] text-[#FF2436] bg-[#FFD600] border-[4px] border-[#050814] rounded-2xl px-5 py-1.5 shadow-[6px_6px_0_#050814]"
                style={{ WebkitTextStroke: '2px #050814', paintOrder: 'stroke fill' }}
              >
                {earlyTapAlert.message}
              </div>
            </div>
          )}

          {activeToast && !earlyTapAlert && (
            <div
              key={activeToast.id}
              className="pointer-events-none absolute top-[28%] left-1/2 -translate-x-1/2 z-40 animate-pop-toast"
            >
              <div
                className={`sticker-tag text-[18px] px-4 py-1 rounded-xl -rotate-2 ${
                  activeToast.message.toUpperCase().includes('KEAMBIL')
                    ? 'bg-[#E60012] text-white'
                    : 'bg-[#0070FF] text-white'
                }`}
              >
                {activeToast.message}
              </div>
            </div>
          )}

          {isResult && room.lastEliminatedNames.length > 0 && (
            <div className="pointer-events-none absolute top-[22%] left-1/2 -translate-x-1/2 z-40 animate-rebutan">
              <div className="font-poster text-[32px] leading-none text-[#FF2436] px-4 py-1.5 bg-[#061844] border-[3px] border-[#050814] rounded-2xl shadow-[5px_5px_0_#050814] -rotate-2 text-center">
                <div>{room.isWinnerZone ? 'LANJUT FINAL!' : 'GUGUR!'}</div>
                <div className="font-body not-italic text-[14px] font-bold text-[#FFD600] mt-0.5 truncate max-w-[240px]">
                  {room.lastEliminatedNames.join(', ')}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Quick-Tap Chair Buttons + Floating Status */}
          <div className="pointer-events-none absolute bottom-3 inset-x-3 z-30 flex flex-col items-center gap-2">
            {isGrabPhase && !isMonitorHost && !isEliminatedSelf && !isSafeSelf && room.chairs.length > 0 && (
              <div className="pointer-events-auto flex flex-wrap justify-center gap-1.5 max-w-[360px]">
                {room.chairs.map((chair) => {
                  const takenByOther =
                    chair.takenByPlayerId !== null && chair.takenByPlayerId !== selfId;
                  const taken =
                    chair.takenByPlayerId !== null || optimisticChairIndex === chair.index;
                  return (
                    <button
                      key={chair.index}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        if (isSafeSelf || optimisticChairRef.current !== null) return;
                        if (takenByOther) {
                          triggerKeambilToast('KEAMBIL!');
                          return;
                        }
                        if (!taken) {
                          optimisticChairRef.current = chair.index;
                          onTapChair(chair.index);
                        }
                      }}
                      className={`btn-chunky min-w-[54px] min-h-[42px] px-2 rounded-xl text-[12px] tabular-nums ${
                        taken ? 'btn-chunky-blue opacity-80' : 'btn-chunky-yellow'
                      }`}
                    >
                      <Armchair size={14} strokeWidth={3} />
                      <span className="truncate max-w-[60px]">
                        {chair.takenByName ? chair.takenByName : chair.index + 1}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {isMonitorHost ? (
              <div className="sticker-tag bg-[#0C2359] text-[#FFD600] px-4 py-1.5 rounded-xl text-[12px]">
                <Eye size={14} strokeWidth={3} />
                <span>
                  {isGrabPhase
                    ? `PEMANTAU · ${alivePlayers.length} pemain · ${emptyChairCount} kursi kosong`
                    : isMusicPlaying
                      ? `PEMANTAU · Musik jalan (${alivePlayers.length} pemain)`
                      : `PEMANTAU · ${room.lastEventMessage || 'Memantau permainan!'}`}
                </span>
              </div>
            ) : isEliminatedSelf ? (
              <div className="sticker-tag bg-[#4B5565] text-white px-4 py-1.5 rounded-xl text-[13px] -rotate-1">
                <Eye size={14} strokeWidth={3} />
                <span>GUGUR · Nonton sampai juara!</span>
              </div>
            ) : isSafeSelf ? (
              <div className="sticker-tag bg-[#00C853] text-[#051C0D] px-4 py-1.5 rounded-xl text-[14px] rotate-1">
                AMAN! DUDUK DI KURSI #{(effectiveSelfChair ?? 0) + 1}
              </div>
            ) : isGrabPhase ? (
              <div className="sticker-tag bg-[#FFD600] text-[#050814] px-4 py-1.5 rounded-xl text-[14px] -rotate-1">
                TAP KURSI KUNING SECEPATNYA!
              </div>
            ) : isMusicPlaying ? (
              <div className="sticker-tag bg-[#0C2359] text-[#FFD600] px-4 py-1.5 rounded-xl text-[13px] rotate-1">
                Musik jalan... tunggu berhenti!
              </div>
            ) : (
              <div className="sticker-tag bg-[#0C2359] text-white px-4 py-1.5 rounded-xl text-[13px]">
                {room.lastEventMessage || 'Siap-siap ronde berikutnya!'}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
