import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, Coins, Lock, QrCode, Shuffle, Sparkles, X } from 'lucide-react';
import { BuyCoinPanel } from './BuyCoinPanel.tsx';
import {
  AVATAR_ACCESSORIES,
  AVATAR_BOTTOM_COLORS,
  AVATAR_BOTTOMS,
  AVATAR_FACES,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_OUTFIT_COLORS,
  AVATAR_PATTERNS,
  AVATAR_SHOE_COLORS,
  AVATAR_SHOES,
  AVATAR_SKINS,
  AVATAR_TOPS,
  DEFAULT_BOY_AVATAR,
  DEFAULT_GIRL_AVATAR,
  encodeAvatarCode,
  filterItemsByGender,
  getStoreItemKey,
  isOwnerUnlimitedCoins,
  loadAvatarStore,
  sanitizeAvatar,
  saveAvatarStore,
  type AvatarConfig,
  type AvatarGender,
  type AvatarStoreData,
  type StoreItemCategory,
} from '../shared/avatar.ts';
import { buildAvatar3D, type AvatarRig } from '../three/avatarBuilder3D.ts';
import { detectSoftwareWebGL } from '../three/studioSceneHelpers.ts';

type StoreTab =
  | 'hair'
  | 'hairColor'
  | 'top'
  | 'topColor'
  | 'pattern'
  | 'bottom'
  | 'bottomColor'
  | 'shoes'
  | 'acc'
  | 'face'
  | 'skin';

const STORE_TABS: Array<{ id: StoreTab; label: string }> = [
  { id: 'hair', label: 'RAMBUT' },
  { id: 'hairColor', label: 'W.RAMBUT' },
  { id: 'top', label: 'ATASAN' },
  { id: 'topColor', label: 'W.ATASAN' },
  { id: 'pattern', label: 'MOTIF' },
  { id: 'bottom', label: 'BAWAHAN' },
  { id: 'bottomColor', label: 'W.BAWAHAN' },
  { id: 'shoes', label: 'SEPATU' },
  { id: 'acc', label: 'AKSESORIS' },
  { id: 'face', label: 'WAJAH' },
  { id: 'skin', label: 'KULIT' },
];

interface SelectedUnownedItem {
  key: string;
  label: string;
  price: number;
}

function getUnownedItems(cfg: AvatarConfig, ownedSet: Set<string>): SelectedUnownedItem[] {
  const missing: SelectedUnownedItem[] = [];
  const check = (
    cat: StoreItemCategory,
    id: number,
    list: Array<{ id: number; label: string; price: number }>
  ) => {
    const item = list[id];
    if (!item || item.price <= 0) return;
    const key = getStoreItemKey(cat, id);
    if (!ownedSet.has(key)) {
      missing.push({ key, label: item.label, price: item.price });
    }
  };

  check('hair', cfg.hair, AVATAR_HAIR_STYLES);
  check('hairColor', cfg.hairColor, AVATAR_HAIR_COLORS);
  check('top', cfg.top, AVATAR_TOPS);
  check('topColor', cfg.topColor, AVATAR_OUTFIT_COLORS);
  check('pattern', cfg.pattern, AVATAR_PATTERNS);
  check('bottom', cfg.bottom, AVATAR_BOTTOMS);
  check('bottomColor', cfg.bottomColor, AVATAR_BOTTOM_COLORS);
  check('shoes', cfg.shoes, AVATAR_SHOES);
  check('shoeColor', cfg.shoeColor, AVATAR_SHOE_COLORS);
  check('acc', cfg.accessory, AVATAR_ACCESSORIES);
  check('face', cfg.face, AVATAR_FACES);
  return missing;
}

function AvatarPreview3D({ avatar }: { avatar: AvatarConfig }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const avatarRef = useRef(avatar);
  const rotYRef = useRef(0.28);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const rigRef = useRef<AvatarRig | null>(null);
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const lastCodeRef = useRef('');

  avatarRef.current = avatar;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = isSoftwareGl ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 0.85 : Math.min(window.devicePixelRatio || 1, 1.5));

    const w = container.clientWidth || 340;
    const h = container.clientHeight || 228;
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 30);
    camera.position.set(0, 1.46, 3.35);
    camera.lookAt(0, 1.04, 0);

    // Bright soft studio portrait lighting
    const hemi = new THREE.HemisphereLight(0xf6f9ff, 0x4b5c94, 1.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff9f0, 1.75);
    key.position.set(1.8, 3.2, 4.4);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xf0f7ff, 1.0);
    fill.position.set(-2.4, 1.8, 3.2);
    scene.add(fill);

    const hairSheen = new THREE.DirectionalLight(0xffffff, 0.72);
    hairSheen.position.set(0, 4.2, 1.8);
    scene.add(hairSheen);

    const rimBlue = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimBlue.position.set(-3.0, 2.2, -2.5);
    scene.add(rimBlue);

    const rimPink = new THREE.DirectionalLight(0xff79b0, 0.7);
    rimPink.position.set(3.0, 1.8, -2.5);
    scene.add(rimPink);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.08, 0.18, 28),
      [
        new THREE.MeshLambertMaterial({ color: 0xffd600 }),
        new THREE.MeshLambertMaterial({ color: 0x0f3080 }),
        new THREE.MeshBasicMaterial({ color: 0x050814 }),
      ]
    );
    pedestal.position.y = -0.09;
    scene.add(pedestal);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.84, 32),
      new THREE.MeshBasicMaterial({ color: 0x19a0ff, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.006;
    scene.add(innerRing);

    const holder = new THREE.Group();
    scene.add(holder);
    rootGroupRef.current = holder;

    const rebuildAvatar = (cfg: AvatarConfig, code: string) => {
      if (rigRef.current) {
        holder.remove(rigRef.current.group);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      const nextRig = buildAvatar3D(cfg, 0, code, false);
      nextRig.labelSprite.visible = false;
      nextRig.ringMesh.visible = false;
      holder.add(nextRig.group);
      rigRef.current = nextRig;
      lastCodeRef.current = code;
    };

    rebuildAvatar(avatarRef.current, encodeAvatarCode(avatarRef.current));

    const onPointerDown = (e: PointerEvent) => {
      draggingRef.current = true;
      lastXRef.current = e.clientX;
      renderer.domElement.style.cursor = 'grabbing';
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture errors
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      rotYRef.current += dx * 0.015;
    };
    const onPointerUp = () => {
      draggingRef.current = false;
      renderer.domElement.style.cursor = 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 340;
      const nh = container.clientHeight || 228;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now() * 0.001;
    const startTime = lastTime;

    const tick = () => {
      if (disposed) return;
      const now = performance.now() * 0.001;
      const dt = Math.min(0.05, Math.max(0.001, now - lastTime));
      lastTime = now;
      const elapsed = now - startTime;

      const curCode = encodeAvatarCode(avatarRef.current);
      if (curCode !== lastCodeRef.current) {
        rebuildAvatar(avatarRef.current, curCode);
      }

      if (!draggingRef.current) {
        rotYRef.current += dt * 0.45;
      }
      holder.rotation.y = rotYRef.current;
      rigRef.current?.setPose('idle', elapsed);

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        rafId = window.setTimeout(tick, 45);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      if (rigRef.current) {
        holder.remove(rigRef.current.group);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      pedestal.geometry.dispose();
      innerRing.geometry.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="w-full h-[228px] relative select-none bg-[radial-gradient(circle_at_50%_44%,#1a4bb8_0%,#09205a_58%,#040d29_100%)]"
    />
  );
}

/** Tiny preview badge for the 10 clothing patterns */
function PatternPreviewBox({ id, baseHex }: { id: number; baseHex: string }) {
  if (id === 1) {
    return (
      <span
        className="w-7 h-7 rounded-lg border-2 border-[#050814]"
        style={{
          backgroundImage: `repeating-linear-gradient(0deg, ${baseHex} 0 5px, #fff 5px 8px)`,
        }}
      />
    );
  }
  if (id === 2) {
    return (
      <span
        className="w-7 h-7 rounded-lg border-2 border-[#050814]"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, ${baseHex} 0 5px, #fff 5px 8px)`,
        }}
      />
    );
  }
  if (id === 3) {
    return (
      <span
        className="w-7 h-7 rounded-lg border-2 border-[#050814]"
        style={{
          backgroundColor: baseHex,
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.45) 0 4px, transparent 4px 10px), repeating-linear-gradient(90deg, rgba(0,0,0,0.35) 0 4px, transparent 4px 10px)',
        }}
      />
    );
  }
  if (id === 4) {
    return (
      <span
        className="w-7 h-7 rounded-lg border-2 border-[#050814]"
        style={{
          backgroundColor: baseHex,
          backgroundImage: 'radial-gradient(#fff 2.2px, transparent 2.5px)',
          backgroundSize: '8px 8px',
        }}
      />
    );
  }
  if (id === 5) {
    return (
      <span
        className="w-7 h-7 rounded-lg border-2 border-[#050814] flex items-center justify-center text-[#FFD600] font-black text-[15px] leading-none"
        style={{ backgroundColor: baseHex }}
      >
        ★
      </span>
    );
  }
  if (id === 6) {
    return (
      <span
        className="w-7 h-7 rounded-lg border-2 border-[#050814]"
        style={{
          backgroundImage: `linear-gradient(0deg, #FFF176 0%, #FF9100 35%, #FF1744 65%, ${baseHex} 100%)`,
        }}
      />
    );
  }
  if (id === 7) {
    return (
      <span
        className="w-7 h-7 rounded-lg border-2 border-[#050814]"
        style={{
          backgroundImage:
            'conic-gradient(#FF6EC7, #00E5FF, #FFD600, #A78BFA, #FF6EC7)',
        }}
      />
    );
  }
  if (id === 8) {
    return (
      <span
        className="w-7 h-7 rounded-lg border-2 border-[#050814]"
        style={{
          backgroundImage:
            'linear-gradient(135deg, #2F3D29 25%, #5A6E4C 25% 50%, #9C8B67 50% 75%, #1E261C 75%)',
        }}
      />
    );
  }
  if (id === 9) {
    return (
      <span
        className="w-7 h-7 rounded-lg border-2 border-[#050814] flex items-center justify-center text-[#00F0FF] font-black text-[14px] leading-none"
        style={{ backgroundColor: baseHex }}
      >
        ⚡
      </span>
    );
  }
  return (
    <span
      className="w-7 h-7 rounded-lg border-2 border-[#050814]"
      style={{ backgroundColor: baseHex }}
    />
  );
}

export function AvatarStoreModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: (data: AvatarStoreData) => void;
}) {
  const [store, setStore] = useState<AvatarStoreData>(() => loadAvatarStore());
  const [activeGender, setActiveGender] = useState<AvatarGender>(
    () => loadAvatarStore().avatar.gender
  );
  const [boyDraft, setBoyDraft] = useState<AvatarConfig>(() => loadAvatarStore().boyAvatar);
  const [girlDraft, setGirlDraft] = useState<AvatarConfig>(() => loadAvatarStore().girlAvatar);
  const [storeSection, setStoreSection] = useState<'avatar' | 'coins'>('avatar');
  const [activeTab, setActiveTab] = useState<StoreTab>('hair');
  const [toast, setToast] = useState<string | null>(null);
  const [ownerUnlimited, setOwnerUnlimited] = useState<boolean>(() => isOwnerUnlimitedCoins());

  const draft = activeGender === 'f' ? girlDraft : boyDraft;
  const updateDraft = (updater: (prev: AvatarConfig) => AvatarConfig) => {
    if (activeGender === 'f') {
      setGirlDraft((prev) => sanitizeAvatar({ ...updater(prev), gender: 'f' }));
    } else {
      setBoyDraft((prev) => sanitizeAvatar({ ...updater(prev), gender: 'm' }));
    }
  };

  useEffect(() => {
    if (!open) return;
    const loaded = loadAvatarStore();
    setStore(loaded);
    setActiveGender(loaded.avatar.gender);
    setBoyDraft(loaded.boyAvatar);
    setGirlDraft(loaded.girlAvatar);
    setOwnerUnlimited(isOwnerUnlimitedCoins());
    setStoreSection('avatar');
    setToast(null);
  }, [open]);

  const genderHairs = useMemo(() => filterItemsByGender(AVATAR_HAIR_STYLES, activeGender), [activeGender]);
  const genderTops = useMemo(() => filterItemsByGender(AVATAR_TOPS, activeGender), [activeGender]);
  const genderBottoms = useMemo(() => filterItemsByGender(AVATAR_BOTTOMS, activeGender), [activeGender]);
  const genderAccessories = useMemo(() => filterItemsByGender(AVATAR_ACCESSORIES, activeGender), [activeGender]);
  const genderFaces = useMemo(() => filterItemsByGender(AVATAR_FACES, activeGender), [activeGender]);

  const ownedSet = useMemo(() => new Set(store.owned), [store.owned]);
  const unownedSelected = useMemo(
    () => (ownerUnlimited ? [] : getUnownedItems(draft, ownedSet)),
    [draft, ownedSet, ownerUnlimited]
  );
  const totalUnownedPrice = useMemo(
    () => unownedSelected.reduce((sum, item) => sum + item.price, 0),
    [unownedSelected]
  );
  const canAfford = ownerUnlimited || store.coins >= totalUnownedPrice;

  if (!open) return null;

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 1800);
  };

  const handleBuyAndSave = () => {
    const cleanBoy = sanitizeAvatar({ ...boyDraft, gender: 'm' });
    const cleanGirl = sanitizeAvatar({ ...girlDraft, gender: 'f' });
    const chosenActive = activeGender === 'f' ? cleanGirl : cleanBoy;

    if (!ownerUnlimited && unownedSelected.length > 0) {
      if (!canAfford) {
        flashToast('Koin kurang! Menang main dapat +10 koin.');
        return;
      }
      const nextOwned = Array.from(
        new Set([...store.owned, ...unownedSelected.map((x) => x.key)])
      );
      const nextStore: AvatarStoreData = {
        ...store,
        coins: store.coins - totalUnownedPrice,
        owned: nextOwned,
        avatar: chosenActive,
        boyAvatar: cleanBoy,
        girlAvatar: cleanGirl,
      };
      saveAvatarStore(nextStore);
      setStore(nextStore);
      onSaved?.(nextStore);
      flashToast(`Berhasil beli ${unownedSelected.length} item!`);
      return;
    }

    const nextStore: AvatarStoreData = {
      ...store,
      avatar: chosenActive,
      boyAvatar: cleanBoy,
      girlAvatar: cleanGirl,
    };
    saveAvatarStore(nextStore);
    setStore(nextStore);
    onSaved?.(nextStore);
    onClose();
  };

  const handleSwitchGender = (g: AvatarGender) => {
    setActiveGender(g);
    flashToast(g === 'f' ? 'Mode Avatar Cewe' : 'Mode Avatar Cowo');
  };

  const handleRandomize = () => {
    const pickOwnedOrFree = (
      cat: StoreItemCategory,
      list: Array<{ id: number; price: number }>
    ) => {
      const pool = ownerUnlimited
        ? list
        : list.filter((it) => it.price === 0 || ownedSet.has(getStoreItemKey(cat, it.id)));
      return pool[Math.floor(Math.random() * pool.length)]?.id ?? list[0]?.id ?? 0;
    };
    updateDraft(() => ({
      gender: activeGender,
      skin: Math.floor(Math.random() * AVATAR_SKINS.length),
      hair: pickOwnedOrFree('hair', genderHairs),
      hairColor: pickOwnedOrFree('hairColor', AVATAR_HAIR_COLORS),
      top: pickOwnedOrFree('top', genderTops),
      topColor: pickOwnedOrFree('topColor', AVATAR_OUTFIT_COLORS),
      pattern: pickOwnedOrFree('pattern', AVATAR_PATTERNS),
      bottom: pickOwnedOrFree('bottom', genderBottoms),
      bottomColor: pickOwnedOrFree('bottomColor', AVATAR_BOTTOM_COLORS),
      shoes: pickOwnedOrFree('shoes', AVATAR_SHOES),
      shoeColor: pickOwnedOrFree('shoeColor', AVATAR_SHOE_COLORS),
      accessory: pickOwnedOrFree('acc', genderAccessories),
      face: pickOwnedOrFree('face', genderFaces),
    }));
  };

  const handleResetToSaved = () => {
    if (activeGender === 'f') setGirlDraft({ ...store.girlAvatar });
    else setBoyDraft({ ...store.boyAvatar });
  };

  const renderBadge = (price: number, key: string | null) => {
    if (ownerUnlimited) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-[#00E676]">
          <Check size={10} strokeWidth={3.5} /> BEBAS
        </span>
      );
    }
    const isOwned = price <= 0 || (key !== null && ownedSet.has(key));
    if (price <= 0) {
      return <span className="text-[9px] font-black text-[#00E676] tracking-wide">GRATIS</span>;
    }
    if (isOwned) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-[#19A0FF]">
          <Check size={10} strokeWidth={3.5} /> MILIK
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-[#FFD600] tabular-nums">
        <Lock size={9} strokeWidth={3} /> {price}
      </span>
    );
  };

  const renderTag = (tag?: 'COWO' | 'CEWE' | 'UNISEX') => {
    if (!tag || tag === 'UNISEX') return null;
    return (
      <span
        className={`text-[7px] font-black px-1 py-[1px] rounded border border-[#050814] leading-none ${
          tag === 'CEWE' ? 'bg-[#FF6BA8] text-[#050814]' : 'bg-[#19A0FF] text-white'
        }`}
      >
        {tag}
      </span>
    );
  };

  const activeTopHex = AVATAR_OUTFIT_COLORS[draft.topColor]?.hex ?? '#1478FF';

  return (
    <div className="fixed inset-0 z-50 bg-[#030a1e]/85 flex justify-center items-stretch sm:items-center sm:p-3">
      <div className="w-full max-w-[430px] h-dvh sm:h-[92vh] flex flex-col bg-[#061844] border-x-[3px] sm:border-[3px] border-[#050814] sm:rounded-2xl shadow-[0_10px_0_#050814] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 bg-[#041030] border-b-[3px] border-[#050814] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles size={17} className="text-[#FFD600] shrink-0" strokeWidth={3} />
            <h2 className="font-poster text-[17px] leading-none text-[#FFD600] tracking-wide truncate">
              STORE
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setStoreSection('coins')}
              className="flex items-center gap-1 bg-[#0C2766] border-2 border-[#050814] rounded-lg px-2 py-1 shadow-[0_2px_0_#050814] cursor-pointer active:scale-95"
              title="Top Up Coin via QRIS"
            >
              <Coins size={13} className="text-[#FFD600]" strokeWidth={3} />
              <span className="font-mono text-[12px] font-black text-[#FFD600] tabular-nums">
                {ownerUnlimited ? '∞ OWNER' : store.coins.toLocaleString('id-ID')}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-chunky btn-chunky-red min-w-[32px] min-h-[32px] px-0 rounded-lg"
              aria-label="Tutup Store"
            >
              <X size={16} strokeWidth={3.5} />
            </button>
          </div>
        </div>

        {/* Store Main Section Switch: HIAS AVATAR vs BUY COIN */}
        <div className="grid grid-cols-2 gap-2 px-3 py-1.5 bg-[#041030] border-b-[3px] border-[#050814] shrink-0">
          <button
            type="button"
            onClick={() => {
              setStore(loadAvatarStore());
              setStoreSection('avatar');
            }}
            className={`btn-chunky min-h-[36px] rounded-xl text-[12px] ${
              storeSection === 'avatar' ? 'btn-chunky-yellow' : 'btn-chunky-dark'
            }`}
          >
            <Sparkles size={13} strokeWidth={3} />
            <span>HIAS AVATAR</span>
          </button>
          <button
            type="button"
            onClick={() => setStoreSection('coins')}
            className={`btn-chunky min-h-[36px] rounded-xl text-[12px] ${
              storeSection === 'coins' ? 'btn-chunky-green' : 'btn-chunky-dark'
            }`}
          >
            <QrCode size={13} strokeWidth={3} />
            <span>BUY COIN</span>
          </button>
        </div>

        {storeSection === 'coins' ? (
          <BuyCoinPanel />
        ) : (
        <>
        {/* Separated COWO / CEWE Avatar Mode Switch */}
        <div className="grid grid-cols-2 gap-2 px-3 py-1.5 bg-[#041030] border-b-2 border-[#050814] shrink-0">
          <button
            type="button"
            onClick={() => handleSwitchGender('m')}
            className={`btn-chunky min-h-[34px] rounded-xl text-[12px] ${
              activeGender === 'm' ? 'btn-chunky-blue' : 'btn-chunky-dark'
            }`}
          >
            AVATAR COWO
          </button>
          <button
            type="button"
            onClick={() => handleSwitchGender('f')}
            className={`btn-chunky min-h-[34px] rounded-xl text-[12px] ${
              activeGender === 'f' ? 'btn-chunky-red' : 'btn-chunky-dark'
            }`}
          >
            AVATAR CEWE
          </button>
        </div>

        {/* Live 3D Avatar Preview Stage */}
        <div className="relative border-b-[3px] border-[#050814] shrink-0">
          <AvatarPreview3D avatar={draft} />

          <button
            type="button"
            onClick={handleRandomize}
            className="btn-chunky btn-chunky-yellow absolute top-2 right-2 min-h-[28px] px-2 rounded-lg text-[10px] z-10"
            aria-label="Acak avatar"
          >
            <Shuffle size={12} strokeWidth={3} />
            <span>ACAK</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const resetBase =
                activeGender === 'f' ? { ...DEFAULT_GIRL_AVATAR } : { ...DEFAULT_BOY_AVATAR };
              updateDraft(() => resetBase);
              flashToast('Kembali ke tampilan default!');
            }}
            className="btn-chunky btn-chunky-dark absolute top-2 left-2 min-h-[28px] px-2 rounded-lg text-[10px] z-10"
          >
            DEFAULT
          </button>

          <div className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] font-bold text-white/75 bg-[#050814]/55 px-2 py-0.5 rounded-md">
            Geser kiri/kanan untuk putar 360°
          </div>

          {toast && (
            <div className="pointer-events-none absolute bottom-8 left-1/2 -translate-x-1/2 z-20 bg-[#FFD600] text-[#050814] border-2 border-[#050814] rounded-lg px-2.5 py-1 text-[11px] font-black shadow-[0_3px_0_#050814] whitespace-nowrap">
              {toast}
            </div>
          )}
        </div>

        {/* Scrollable Category Tabs (11 rich tabs!) */}
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#041030] border-b-2 border-[#050814] overflow-x-auto no-scrollbar shrink-0">
          {STORE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`btn-chunky shrink-0 min-h-[30px] px-2.5 rounded-lg text-[10px] ${
                activeTab === tab.id ? 'btn-chunky-yellow' : 'btn-chunky-dark'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Item Grid (10+ items in EVERY category!) */}
        <div className="flex-1 overflow-y-auto show-scroll p-2.5 space-y-2.5">
          {activeTab === 'hair' && (
            <div className="grid grid-cols-3 gap-2">
              {genderHairs.map((item) => {
                const selected = draft.hair === item.id;
                const key = getStoreItemKey('hair', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, hair: item.id }))}
                    className={`flex flex-col items-center justify-between gap-1 p-2 min-h-[66px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-end min-h-[12px]">
                      {renderTag(item.tag)}
                    </div>
                    <div className="text-[10.5px] font-extrabold text-white text-center leading-tight">
                      {item.label}
                    </div>
                    {renderBadge(item.price, key)}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'hairColor' && (
            <div className="grid grid-cols-3 gap-2">
              {AVATAR_HAIR_COLORS.map((item) => {
                const selected = draft.hairColor === item.id;
                const key = getStoreItemKey('hairColor', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, hairColor: item.id }))}
                    className={`flex flex-col items-center gap-1 p-2 min-h-[68px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-lg border-2 border-[#050814]"
                      style={{ backgroundColor: item.hex }}
                    />
                    <span className="text-[10px] font-extrabold text-white leading-tight truncate max-w-full">
                      {item.label}
                    </span>
                    {renderBadge(item.price, key)}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'top' && (
            <div className="grid grid-cols-3 gap-2">
              {genderTops.map((item) => {
                const selected = draft.top === item.id;
                const key = getStoreItemKey('top', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, top: item.id }))}
                    className={`flex flex-col items-center justify-between gap-1 p-2 min-h-[66px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-end min-h-[12px]">
                      {renderTag(item.tag)}
                    </div>
                    <div className="text-[10.5px] font-extrabold text-white text-center leading-tight">
                      {item.label}
                    </div>
                    {renderBadge(item.price, key)}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'topColor' && (
            <div className="grid grid-cols-3 gap-2">
              {AVATAR_OUTFIT_COLORS.map((item) => {
                const selected = draft.topColor === item.id;
                const key = getStoreItemKey('topColor', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, topColor: item.id }))}
                    className={`flex flex-col items-center gap-1 p-2 min-h-[68px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-lg border-2 border-[#050814]"
                      style={{ backgroundColor: item.hex }}
                    />
                    <span className="text-[10px] font-extrabold text-white leading-tight truncate max-w-full">
                      {item.label}
                    </span>
                    {renderBadge(item.price, key)}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'pattern' && (
            <div className="grid grid-cols-3 gap-2">
              {AVATAR_PATTERNS.map((item) => {
                const selected = draft.pattern === item.id;
                const key = getStoreItemKey('pattern', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, pattern: item.id }))}
                    className={`flex flex-col items-center gap-1 p-2 min-h-[68px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <PatternPreviewBox id={item.id} baseHex={activeTopHex} />
                    <span className="text-[10px] font-extrabold text-white text-center leading-tight">
                      {item.label}
                    </span>
                    {renderBadge(item.price, key)}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'bottom' && (
            <div className="grid grid-cols-3 gap-2">
              {genderBottoms.map((item) => {
                const selected = draft.bottom === item.id;
                const key = getStoreItemKey('bottom', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, bottom: item.id }))}
                    className={`flex flex-col items-center justify-between gap-1 p-2 min-h-[66px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-end min-h-[12px]">
                      {renderTag(item.tag)}
                    </div>
                    <div className="text-[10.5px] font-extrabold text-white text-center leading-tight">
                      {item.label}
                    </div>
                    {renderBadge(item.price, key)}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'bottomColor' && (
            <div className="grid grid-cols-3 gap-2">
              {AVATAR_BOTTOM_COLORS.map((item) => {
                const selected = draft.bottomColor === item.id;
                const key = getStoreItemKey('bottomColor', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, bottomColor: item.id }))}
                    className={`flex flex-col items-center gap-1 p-2 min-h-[68px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-lg border-2 border-[#050814]"
                      style={{ backgroundColor: item.hex }}
                    />
                    <span className="text-[10px] font-extrabold text-white leading-tight truncate max-w-full">
                      {item.label}
                    </span>
                    {renderBadge(item.price, key)}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'shoes' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                {AVATAR_SHOES.map((item) => {
                  const selected = draft.shoes === item.id;
                  const key = getStoreItemKey('shoes', item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => updateDraft((prev) => ({ ...prev, shoes: item.id }))}
                      className={`flex flex-col items-center justify-between gap-1 p-2 min-h-[60px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                        selected
                          ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                          : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                      }`}
                    >
                      <div className="text-[10.5px] font-extrabold text-white text-center leading-tight mt-1">
                        {item.label}
                      </div>
                      {renderBadge(item.price, key)}
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="text-[10px] font-black text-white/75 tracking-wider uppercase mb-1.5 px-0.5">
                  WARNA SEPATU
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {AVATAR_SHOE_COLORS.map((col) => {
                    const selected = draft.shoeColor === col.id;
                    const key = getStoreItemKey('shoeColor', col.id);
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => updateDraft((prev) => ({ ...prev, shoeColor: col.id }))}
                        className={`flex flex-col items-center gap-0.5 p-1.5 rounded-lg border-2 cursor-pointer active:scale-95 ${
                          selected
                            ? 'bg-[#1746A8] border-[#FFD600]'
                            : 'bg-[#081C4D] border-[#050814]'
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-md border-2 border-[#050814]"
                          style={{ backgroundColor: col.hex }}
                        />
                        {renderBadge(col.price, key)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'acc' && (
            <div className="grid grid-cols-3 gap-2">
              {genderAccessories.map((item) => {
                const selected = draft.accessory === item.id;
                const key = getStoreItemKey('acc', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, accessory: item.id }))}
                    className={`flex flex-col items-center justify-between gap-1 p-2 min-h-[66px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-end min-h-[12px]">
                      {renderTag(item.tag)}
                    </div>
                    <div className="text-[10.5px] font-extrabold text-white text-center leading-tight">
                      {item.label}
                    </div>
                    {renderBadge(item.price, key)}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'face' && (
            <div className="grid grid-cols-3 gap-2">
              {genderFaces.map((item) => {
                const selected = draft.face === item.id;
                const key = getStoreItemKey('face', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, face: item.id }))}
                    className={`flex flex-col items-center justify-between gap-1 p-2 min-h-[66px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-end min-h-[12px]">
                      {renderTag(item.tag)}
                    </div>
                    <div className="text-[10.5px] font-extrabold text-white text-center leading-tight">
                      {item.label}
                    </div>
                    {renderBadge(item.price, key)}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'skin' && (
            <div className="grid grid-cols-3 gap-2">
              {AVATAR_SKINS.map((item) => {
                const selected = draft.skin === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, skin: item.id }))}
                    className={`flex flex-col items-center gap-1.5 p-2.5 min-h-[68px] rounded-xl border-[2.5px] cursor-pointer active:scale-95 ${
                      selected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-full border-2 border-[#050814]"
                      style={{ backgroundColor: item.hex }}
                    />
                    <span className="text-[10px] font-extrabold text-white leading-tight">
                      {item.label}
                    </span>
                    <span className="text-[9px] font-black text-[#00E676]">GRATIS</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-3 py-2.5 bg-[#041030] border-t-[3px] border-[#050814] shrink-0 flex flex-col gap-1">
          {unownedSelected.length > 0 ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetToSaved}
                className="btn-chunky btn-chunky-dark min-h-[42px] px-3 rounded-xl text-[11px] shrink-0"
              >
                BATAL
              </button>
              <button
                type="button"
                onClick={handleBuyAndSave}
                disabled={!canAfford}
                className={`btn-chunky flex-1 min-h-[42px] px-3 rounded-xl text-[12px] ${
                  canAfford ? 'btn-chunky-yellow' : 'btn-chunky-dark opacity-70'
                }`}
              >
                <Coins size={15} strokeWidth={3} />
                <span className="tabular-nums">
                  {canAfford
                    ? `BELI & PAKAI (${totalUnownedPrice.toLocaleString('id-ID')})`
                    : `KOIN KURANG (${totalUnownedPrice.toLocaleString('id-ID')})`}
                </span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleBuyAndSave}
              className="btn-chunky btn-chunky-green w-full min-h-[42px] rounded-xl text-[14px]"
            >
              <Check size={16} strokeWidth={3.5} />
              <span>{activeGender === 'f' ? 'PAKAI AVATAR CEWE' : 'PAKAI AVATAR COWO'}</span>
            </button>
          )}
          <div className="text-center text-[9px] font-bold text-white/60">
            {ownerUnlimited
              ? 'Mode Owner aktif — semua item bebas dipakai tanpa batas!'
              : 'Setiap menang main dapat +10 koin avatar!'}
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
}
