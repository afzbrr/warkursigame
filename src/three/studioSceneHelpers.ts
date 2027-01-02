import * as THREE from 'three';

/** Detect software WebGL (SwiftShader/llvmpipe/WARP) strictly for rendering cost */
export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

/** Procedural radial electric-blue & chili-red checkered game-show stage texture */
export function createStageFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2;

  const slices = 16;
  const rings = 4;

  // Outer golden border base
  ctx.fillStyle = '#050814';
  ctx.fillRect(0, 0, size, size);

  for (let r = rings; r >= 1; r--) {
    const outerR = (r / rings) * (radius - 28);
    const innerR = ((r - 1) / rings) * (radius - 28);
    for (let s = 0; s < slices; s++) {
      const a0 = (s / slices) * Math.PI * 2;
      const a1 = ((s + 1) / slices) * Math.PI * 2;
      const isBlue = (s + r) % 2 === 0;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, a0, a1);
      ctx.arc(cx, cy, innerR, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = isBlue ? '#0066FF' : '#E60012';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#050814';
      ctx.stroke();
    }
  }

  // Glossy concentric sheen ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 14, 0, Math.PI * 2);
  ctx.lineWidth = 24;
  ctx.strokeStyle = '#FFD600';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius - 28, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#050814';
  ctx.stroke();

  // Center golden medallion
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.fillStyle = '#FFD600';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#050814';
  ctx.stroke();

  // Inner star emblem
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? 52 : 24;
    const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#E60012';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#050814';
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural outer studio tiled floor texture */
export function createStudioOuterFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 360);
  grad.addColorStop(0, '#0E2E7A');
  grad.addColorStop(1, '#040E29');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(0, 149, 255, 0.22)';
  ctx.lineWidth = 3;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

/** Procedural soft radial contact shadow texture */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(3, 6, 18, 0.65)');
  g.addColorStop(0.55, 'rgba(3, 6, 18, 0.28)');
  g.addColorStop(1, 'rgba(3, 6, 18, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural back wall studio neon sign texture ("WAR KURSI GAME") */
export function createNeonSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 280;
  const ctx = canvas.getContext('2d')!;

  // Dark backing panel
  ctx.fillStyle = '#051133';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Double glowing neon frame
  ctx.strokeStyle = '#0095FF';
  ctx.lineWidth = 18;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
  ctx.strokeStyle = '#FFD600';
  ctx.lineWidth = 7;
  ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

  // Corner stars
  const drawStar = (x: number, y: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 18 : 8;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  };
  drawStar(72, 72, '#FFD600');
  drawStar(canvas.width - 72, 72, '#FF2436');
  drawStar(72, canvas.height - 72, '#FF2436');
  drawStar(canvas.width - 72, canvas.height - 72, '#FFD600');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // WAR in electric blue
  ctx.save();
  ctx.translate(280, 140);
  ctx.transform(1, 0, -0.14, 1, 0, 0);
  ctx.font = '900 italic 128px "Archivo Black", Impact, sans-serif';
  ctx.lineWidth = 20;
  ctx.strokeStyle = '#050814';
  ctx.strokeText('WAR', 0, 0);
  ctx.shadowColor = '#0095FF';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#19A0FF';
  ctx.fillText('WAR', 0, 0);
  ctx.restore();

  // KURSI in chili red
  ctx.save();
  ctx.translate(650, 140);
  ctx.transform(1, 0, -0.14, 1, 0, 0);
  ctx.font = '900 italic 128px "Archivo Black", Impact, sans-serif';
  ctx.lineWidth = 20;
  ctx.strokeStyle = '#050814';
  ctx.strokeText('KURSI', 0, 0);
  ctx.shadowColor = '#FF1E2D';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#FF2B3B';
  ctx.fillText('KURSI', 0, 0);
  ctx.restore();

  // Tilted yellow GAME sticker
  ctx.save();
  ctx.translate(865, 206);
  ctx.rotate(-0.14);
  ctx.fillStyle = '#FFD600';
  ctx.strokeStyle = '#050814';
  ctx.lineWidth = 8;
  ctx.fillRect(-92, -32, 184, 64);
  ctx.strokeRect(-92, -32, 184, 64);
  ctx.font = '900 italic 44px "Archivo Black", Impact, sans-serif';
  ctx.fillStyle = '#050814';
  ctx.fillText('GAME', 0, 4);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Dynamic back-wall scoreboard texture (countdown timer in lobby, round/REBUTAN in game) */
export class ScoreboardTextureManager {
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContext2D;
  public texture: THREE.CanvasTexture;
  private lastKey = '';

  constructor(maxAnisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 192;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.min(4, maxAnisotropy);
    this.update('WAKTU DAFTAR', '03:00', '#FFD600', '#071B4A');
  }

  public update(label: string, bigText: string, accentColor: string, bgColor: string): void {
    const key = `${label}|${bigText}|${accentColor}|${bgColor}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);

    // Thick border
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 14;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // Label row
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 30px "Fredoka", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, w / 2, 46);

    // Big bold scoreboard text
    ctx.font = bigText.length > 6
      ? '900 italic 66px "Archivo Black", Impact, sans-serif'
      : '900 96px "JetBrains Mono", monospace';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#050814';
    ctx.strokeText(bigText, w / 2, 122);
    ctx.fillStyle = accentColor;
    ctx.fillText(bigText, w / 2, 122);

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

/** Crisp front number texture for 3D podium blocks (1, 2, 3) */
export function createPodiumNumberTexture(
  rank: number,
  bgColor: string,
  textColor: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#050814';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 238);

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, 208, 208);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 italic 164px "Archivo Black", Impact, sans-serif';
  ctx.lineWidth = 20;
  ctx.strokeStyle = '#050814';
  ctx.strokeText(String(rank), 128, 134);
  ctx.fillStyle = textColor;
  ctx.fillText(String(rank), 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Glowing neon back-wall texture for "SANG JUARA!" winner ceremony */
export function createSangJuaraTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0E0A26';
  ctx.fillRect(0, 0, 768, 256);

  ctx.strokeStyle = '#FFD600';
  ctx.lineWidth = 18;
  ctx.strokeRect(14, 14, 740, 228);

  ctx.strokeStyle = '#FF2436';
  ctx.lineWidth = 8;
  ctx.strokeRect(30, 30, 708, 196);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(384, 132);
  ctx.transform(1, 0, -0.1, 1, 0, 0);
  ctx.font = '900 italic 112px "Archivo Black", Impact, sans-serif';
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#050814';
  ctx.strokeText('SANG JUARA!', 0, 0);
  ctx.shadowColor = '#FFD600';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#FFE44D';
  ctx.fillText('SANG JUARA!', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Cute multi-point spinning 3D golden crown */
export function buildCrown3D(): THREE.Group {
  const crown = new THREE.Group();
  const goldMat = new THREE.MeshLambertMaterial({
    color: 0xffd600,
    emissive: 0xb38200,
    emissiveIntensity: 0.45,
  });
  const gemRed = new THREE.MeshBasicMaterial({ color: 0xff2436 });
  const gemBlue = new THREE.MeshBasicMaterial({ color: 0x00b0ff });

  const baseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.2, 0.16, 12),
    goldMat
  );
  baseRing.position.y = 0.08;
  crown.add(baseRing);

  const spikeGeo = new THREE.ConeGeometry(0.075, 0.22, 6);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(spikeGeo, goldMat);
    spike.position.set(Math.cos(a) * 0.2, 0.23, Math.sin(a) * 0.2);
    crown.add(spike);

    const gem = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 6, 6),
      i % 2 === 0 ? gemRed : gemBlue
    );
    gem.position.set(Math.cos(a) * 0.22, 0.09, Math.sin(a) * 0.22);
    crown.add(gem);
  }
  return crown;
}

export interface PodiumSlot {
  rank: number;
  x: number;
  topY: number;
  z: number;
}

export interface PodiumRig {
  group: THREE.Group;
  slots: Map<number, PodiumSlot>;
  dispose: () => void;
}

/** Stepped 3D TV game-show podium (snug 1 tier for 1 winner, 2 tiers for 2, full 3 steps for 3+) */
export function buildPodium3D(
  winnerCount: number,
  shadowTex: THREE.CanvasTexture
): PodiumRig {
  const group = new THREE.Group();
  const slots = new Map<number, PodiumSlot>();

  const makeBlock = (
    rank: number,
    w: number,
    h: number,
    d: number,
    x: number,
    z: number,
    bodyHex: number,
    numBgHex: string,
    numTextHex: string
  ) => {
    const numTex = createPodiumNumberTexture(rank, numBgHex, numTextHex);
    const sideMat = new THREE.MeshLambertMaterial({ color: bodyHex });
    const topMat = new THREE.MeshLambertMaterial({
      color: rank === 1 ? 0xffe44d : bodyHex,
      emissive: rank === 1 ? 0x664900 : 0x000000,
    });
    const frontMat = new THREE.MeshLambertMaterial({ map: numTex });

    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      frontMat,
      sideMat,
    ]);
    block.position.set(x, h / 2, z);
    group.add(block);

    // Crisp rim cap on top of each podium tier
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, 0.06, d + 0.08),
      new THREE.MeshLambertMaterial({ color: 0xffffff })
    );
    cap.position.set(x, h + 0.01, z);
    group.add(cap);

    // Soft contact shadow directly under block
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 0.55, d + 0.55),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
      })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, 0.016, z);
    group.add(sh);

    slots.set(rank, { rank, x, topY: h + 0.04, z });
  };

  if (winnerCount <= 1) {
    // Strictly 1 snug centered golden tier sized right for the champion stickman!
    makeBlock(1, 1.18, 0.92, 1.18, 0, -0.35, 0xffc400, '#FFD600', '#050814');
  } else if (winnerCount === 2) {
    makeBlock(1, 1.16, 1.04, 1.16, 0.58, -0.35, 0xffc400, '#FFD600', '#050814');
    makeBlock(2, 1.06, 0.64, 1.06, -0.58, -0.35, 0x0070ff, '#0070FF', '#FFFFFF');
  } else {
    makeBlock(1, 1.14, 1.08, 1.14, 0, -0.35, 0xffc400, '#FFD600', '#050814');
    makeBlock(2, 1.04, 0.72, 1.04, -1.12, -0.35, 0x0070ff, '#0070FF', '#FFFFFF');
    makeBlock(3, 1.04, 0.44, 1.04, 1.12, -0.35, 0xe60012, '#E60012', '#FFFFFF');
  }

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if ('map' in m && m.map instanceof THREE.Texture && m.map !== shadowTex) {
            m.map.dispose();
          }
          m.dispose();
        });
      }
    });
  };

  return { group, slots, dispose };
}

/** Generate yellow tilted sticker name + optional SIAP/BELUM SIAP or big DAPAT prize sticker */
export function createPlayerLabelTexture(
  name: string,
  statusText: string | null,
  statusColor: string,
  isSelf: boolean,
  prizeText?: string | null
): THREE.CanvasTexture {
  const hasBottom = Boolean(prizeText || statusText);
  const canvas = document.createElement('canvas');
  canvas.width = prizeText ? 420 : 320;
  canvas.height = hasBottom ? (prizeText ? 156 : 128) : 80;
  const ctx = canvas.getContext('2d')!;
  const cx = canvas.width / 2;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Name sticker (yellow tilted sticker!)
  ctx.save();
  ctx.translate(cx, prizeText ? 48 : 42);
  ctx.rotate(-0.045);

  const displayName = name.length > 13 ? `${name.slice(0, 12)}…` : name;
  ctx.font = prizeText
    ? '900 48px "Fredoka", system-ui, sans-serif'
    : '900 40px "Fredoka", system-ui, sans-serif';
  const maxNameW = prizeText ? 360 : 276;
  const textWidth = Math.min(maxNameW, Math.max(128, ctx.measureText(displayName).width + 44));
  const boxH = prizeText ? 62 : 54;

  // Hard offset shadow
  ctx.fillStyle = '#050814';
  ctx.beginPath();
  ctx.roundRect(-textWidth / 2 + 5, -boxH / 2 + 5, textWidth, boxH, 13);
  ctx.fill();

  // Sticker background
  ctx.fillStyle = isSelf ? '#FFE600' : '#FFD600';
  ctx.strokeStyle = '#050814';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(-textWidth / 2, -boxH / 2, textWidth, boxH, 13);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#050814';
  ctx.fillText(displayName, 0, 2);
  ctx.restore();

  // Prize badge (big readable winner prize!) OR lobby status badge underneath name
  const bottomLabel = prizeText || statusText;
  if (bottomLabel) {
    ctx.save();
    ctx.translate(cx, prizeText ? 114 : 96);
    ctx.rotate(prizeText ? 0.03 : 0.02);
    ctx.font = prizeText
      ? '900 32px "Fredoka", system-ui, sans-serif'
      : '900 26px "Fredoka", system-ui, sans-serif';
    const maxW = prizeText ? 392 : 250;
    const shown =
      bottomLabel.length > 22 ? `${bottomLabel.slice(0, 21)}…` : bottomLabel;
    const sw = Math.min(maxW, Math.max(140, ctx.measureText(shown).width + 40));
    const sh = prizeText ? 52 : 38;

    ctx.fillStyle = '#050814';
    ctx.beginPath();
    ctx.roundRect(-sw / 2 + 4, -sh / 2 + 4, sw, sh, 11);
    ctx.fill();

    ctx.fillStyle = prizeText ? '#E60012' : statusColor;
    ctx.strokeStyle = '#050814';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(-sw / 2, -sh / 2, sw, sh, 11);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(shown, 0, 1);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface ChairRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  seatMat: THREE.MeshLambertMaterial;
  backMat: THREE.MeshLambertMaterial;
  glowRing: THREE.Mesh;
  glowMat: THREE.MeshBasicMaterial;
  ownerSprite: THREE.Sprite;
  ownerMat: THREE.SpriteMaterial;
  setState: (state: 'red' | 'yellow' | 'blue') => void;
  setOwner: (name: string | null, isSelf: boolean) => void;
  dispose: () => void;
}

/** Composite 10-part 3D game-show chair pivoted at bottom-center (y = 0) */
export function buildChair3D(
  chairIndex: number,
  shadowTex: THREE.CanvasTexture
): ChairRig {
  const group = new THREE.Group();
  group.name = `chair-${chairIndex}`;

  const metalMat = new THREE.MeshLambertMaterial({
    color: 0xd8dfee,
  });

  const footMat = new THREE.MeshLambertMaterial({
    color: 0x0a0f1f,
  });

  const seatMat = new THREE.MeshLambertMaterial({
    color: 0xe60012,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });

  const backMat = new THREE.MeshLambertMaterial({
    color: 0xff2436,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  // Pulsing grab highlight ring around chair base
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffd600,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glowRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.64, 28), glowMat);
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.025;
  group.add(glowRing);

  // 4 chrome legs with dark rubber foot caps (contact shadow handles grounding cleanly & fast)
  const legGeo = new THREE.CylinderGeometry(0.036, 0.03, 0.54, 8);
  const footGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.04, 8);
  const legPositions: Array<[number, number]> = [
    [-0.28, -0.26],
    [0.28, -0.26],
    [-0.28, 0.26],
    [0.28, 0.26],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, metalMat);
    leg.position.set(lx, 0.27, lz);
    group.add(leg);

    const foot = new THREE.Mesh(footGeo, footMat);
    foot.position.set(lx, 0.02, lz);
    group.add(foot);
  }

  // Seat cushion + bevel rim
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.11, 0.68), seatMat);
  seat.position.set(0, 0.56, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  group.add(seat);

  const seatTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.05, 0.72),
    metalMat
  );
  seatTrim.position.set(0, 0.51, 0);
  group.add(seatTrim);

  // 2 backrest posts
  const postGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.72, 8);
  const postL = new THREE.Mesh(postGeo, metalMat);
  postL.position.set(-0.26, 0.9, -0.29);
  postL.rotation.x = -0.1;
  group.add(postL);

  const postR = new THREE.Mesh(postGeo, metalMat);
  postR.position.set(0.26, 0.9, -0.29);
  postR.rotation.x = -0.1;
  group.add(postR);

  // Padded backrest
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, 0.11), backMat);
  backrest.position.set(0, 1.07, -0.32);
  backrest.rotation.x = -0.1;
  backrest.castShadow = true;
  group.add(backrest);

  // Generous invisible hitbox for snappy zero-miss mobile touch raycasting
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.88, 0.88, 2.05, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.set(0, 1.0, 0);
  hitProxy.userData.chairIndex = chairIndex;
  group.add(hitProxy);

  // Owner name sticker stuck right on the chair backrest when taken!
  const ownerMat = new THREE.SpriteMaterial({
    transparent: true,
    depthTest: false,
  });
  const ownerSprite = new THREE.Sprite(ownerMat);
  ownerSprite.position.set(0, 1.32, -0.22);
  ownerSprite.scale.set(1.45, 0.42, 1);
  ownerSprite.renderOrder = 12;
  ownerSprite.visible = false;
  group.add(ownerSprite);

  let lastOwnerKey = '';
  const setOwner = (name: string | null, isSelf: boolean) => {
    const key = name ? `${name}|${isSelf}` : '';
    if (key === lastOwnerKey) return;
    lastOwnerKey = key;
    if (!name) {
      ownerSprite.visible = false;
      return;
    }
    const prev = ownerMat.map;
    ownerMat.map = createPlayerLabelTexture(
      isSelf ? `${name} (KAMU)` : name,
      null,
      '#00C853',
      isSelf
    );
    ownerMat.needsUpdate = true;
    ownerSprite.visible = true;
    prev?.dispose();
  };

  let lastState: 'red' | 'yellow' | 'blue' | '' = '';
  const setState = (state: 'red' | 'yellow' | 'blue') => {
    if (state === lastState) return;
    lastState = state;
    if (state === 'red') {
      seatMat.color.setHex(0xe60012);
      backMat.color.setHex(0xff2436);
      seatMat.emissive.setHex(0x000000);
      backMat.emissive.setHex(0x000000);
      seatMat.emissiveIntensity = 0;
      backMat.emissiveIntensity = 0;
      glowMat.opacity = 0;
    } else if (state === 'yellow') {
      seatMat.color.setHex(0xffd600);
      backMat.color.setHex(0xffe64d);
      seatMat.emissive.setHex(0xffb300);
      backMat.emissive.setHex(0xffb300);
      seatMat.emissiveIntensity = 0.45;
      backMat.emissiveIntensity = 0.55;
      glowMat.opacity = 0.88;
    } else {
      seatMat.color.setHex(0x0066ff);
      backMat.color.setHex(0x1ea3ff);
      seatMat.emissive.setHex(0x0040cc);
      backMat.emissive.setHex(0x0040cc);
      seatMat.emissiveIntensity = 0.3;
      backMat.emissiveIntensity = 0.3;
      glowMat.opacity = 0;
    }
  };

  const dispose = () => {
    ownerMat.map?.dispose();
    ownerMat.dispose();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  return {
    group,
    hitProxy,
    seatMat,
    backMat,
    glowRing,
    glowMat,
    ownerSprite,
    ownerMat,
    setState,
    setOwner,
    dispose,
  };
}

export interface PlayerMarkerRig {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  coreDisc: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  phaseOffset: number;
  lastLabelKey: string;
  setLabel: (name: string, statusText: string | null, statusColor: string, isSelf: boolean) => void;
  setOpacity: (alpha: number) => void;
  dispose: () => void;
}

/** Character-less player marker: ONLY floating tilted yellow sticker name + glowing floor light ring */
export function buildPlayerMarker3D(
  colorHex: string,
  phaseOffset: number
): PlayerMarkerRig {
  const group = new THREE.Group();
  const baseColor = new THREE.Color(colorHex);

  // Outer glowing light ring flat on stage floor
  const ringMat = new THREE.MeshBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.46, 28), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.032;
  group.add(ringMesh);

  // Soft translucent inner floor glow disc
  const coreMat = new THREE.MeshBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const coreDisc = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), coreMat);
  coreDisc.rotation.x = -Math.PI / 2;
  coreDisc.position.y = 0.028;
  group.add(coreDisc);

  // Floating tilted yellow sticker name hovering above the floor ring
  const labelMat = new THREE.SpriteMaterial({
    transparent: true,
    depthTest: false,
  });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 1.32, 0);
  labelSprite.scale.set(1.85, 0.72, 1);
  labelSprite.renderOrder = 10;
  group.add(labelSprite);

  const rig: PlayerMarkerRig = {
    group,
    ringMesh,
    ringMat,
    coreDisc,
    coreMat,
    labelSprite,
    labelMat,
    phaseOffset,
    lastLabelKey: '',
    setLabel(name, statusText, statusColor, isSelf) {
      const key = `${name}|${statusText ?? ''}|${statusColor}|${isSelf}`;
      if (key === rig.lastLabelKey) return;
      rig.lastLabelKey = key;
      const prevMap = rig.labelMat.map;
      rig.labelMat.map = createPlayerLabelTexture(name, statusText, statusColor, isSelf);
      rig.labelSprite.scale.set(1.85, statusText ? 0.74 : 0.48, 1);
      rig.labelMat.needsUpdate = true;
      prevMap?.dispose();
    },
    setOpacity(alpha) {
      ringMat.opacity = 0.92 * alpha;
      coreMat.opacity = 0.28 * alpha;
      labelMat.opacity = alpha;
    },
    dispose() {
      rig.labelMat.map?.dispose();
      rig.labelMat.dispose();
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
    },
  };

  return rig;
}

export interface StickmanRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  bodyMat: THREE.MeshLambertMaterial;
  headMat: THREE.MeshLambertMaterial;
  bandMat: THREE.MeshLambertMaterial;
  eyeGroup: THREE.Group;
  happyMouth: THREE.Mesh;
  normalSmile: THREE.Mesh;
  eliminatedEyes: THREE.Group;
  crown: THREE.Group;
  phaseOffset: number;
  lastLabelKey: string;
  originalColor: THREE.Color;
  originalAccent: THREE.Color;
  setLabel: (
    name: string,
    statusText: string | null,
    statusColor: string,
    isSelf: boolean,
    prizeText?: string | null
  ) => void;
  setEliminated: (elim: boolean) => void;
  setWinnerFace: (happy: boolean, showCrown: boolean) => void;
  dispose: () => void;
}

interface SharedStickmanAssets {
  shadowGeo: THREE.PlaneGeometry;
  legGeo: THREE.CapsuleGeometry;
  sockGeo: THREE.CylinderGeometry;
  soleGeo: THREE.BoxGeometry;
  upperGeo: THREE.BoxGeometry;
  toeGeo: THREE.SphereGeometry;
  heelGeo: THREE.BoxGeometry;
  torsoGeo: THREE.CapsuleGeometry;
  neckGeo: THREE.CylinderGeometry;
  collarGeo: THREE.TorusGeometry;
  chestStripeGeo: THREE.CylinderGeometry;
  chestBadgeGeo: THREE.CylinderGeometry;
  beltGeo: THREE.TorusGeometry;
  buckleGeo: THREE.BoxGeometry;
  armCapGeo: THREE.CapsuleGeometry;
  shoulderGeo: THREE.SphereGeometry;
  wristGeo: THREE.CylinderGeometry;
  handGeo: THREE.SphereGeometry;
  headGeo: THREE.SphereGeometry;
  earGeo: THREE.SphereGeometry;
  hpRailGeo: THREE.TorusGeometry;
  hpBandGeo: THREE.TorusGeometry;
  earCushionGeo: THREE.CylinderGeometry;
  earShellGeo: THREE.CylinderGeometry;
  earRimGeo: THREE.TorusGeometry;
  earDotGeo: THREE.CylinderGeometry;
  eyeGeo: THREE.SphereGeometry;
  catchGeo: THREE.SphereGeometry;
  browGeo: THREE.CapsuleGeometry;
  blushGeo: THREE.CircleGeometry;
  smileGeo: THREE.TorusGeometry;
  happyMouthGeo: THREE.CircleGeometry;
  tongueGeo: THREE.CircleGeometry;
  xBarGeo: THREE.BoxGeometry;
  frownGeo: THREE.TorusGeometry;
  darkTrimMat: THREE.MeshLambertMaterial;
  outlineMat: THREE.MeshBasicMaterial;
  cushionMat: THREE.MeshLambertMaterial;
  eyeMat: THREE.MeshBasicMaterial;
  catchlightMat: THREE.MeshBasicMaterial;
  blushMat: THREE.MeshBasicMaterial;
  mouthInnerMat: THREE.MeshBasicMaterial;
  tongueMat: THREE.MeshBasicMaterial;
}

let _sharedStickmanAssets: SharedStickmanAssets | null = null;
function getSharedStickmanAssets(): SharedStickmanAssets {
  if (_sharedStickmanAssets) return _sharedStickmanAssets;
  _sharedStickmanAssets = {
    shadowGeo: new THREE.PlaneGeometry(1.12, 1.12),
    legGeo: new THREE.CapsuleGeometry(0.082, 0.31, 4, 8),
    sockGeo: new THREE.CylinderGeometry(0.088, 0.082, 0.065, 8),
    soleGeo: new THREE.BoxGeometry(0.2, 0.055, 0.31),
    upperGeo: new THREE.BoxGeometry(0.18, 0.095, 0.21),
    toeGeo: new THREE.SphereGeometry(0.092, 8, 6),
    heelGeo: new THREE.BoxGeometry(0.16, 0.04, 0.03),
    torsoGeo: new THREE.CapsuleGeometry(0.205, 0.28, 5, 10),
    neckGeo: new THREE.CylinderGeometry(0.088, 0.1, 0.12, 8),
    collarGeo: new THREE.TorusGeometry(0.135, 0.028, 6, 12),
    chestStripeGeo: new THREE.CylinderGeometry(0.217, 0.213, 0.085, 12, 1, true),
    chestBadgeGeo: new THREE.CylinderGeometry(0.058, 0.058, 0.024, 10),
    beltGeo: new THREE.TorusGeometry(0.19, 0.024, 5, 12),
    buckleGeo: new THREE.BoxGeometry(0.075, 0.05, 0.028),
    armCapGeo: new THREE.CapsuleGeometry(0.064, 0.29, 4, 7),
    shoulderGeo: new THREE.SphereGeometry(0.084, 7, 6),
    wristGeo: new THREE.CylinderGeometry(0.072, 0.068, 0.055, 8),
    handGeo: new THREE.SphereGeometry(0.086, 8, 8),
    headGeo: new THREE.SphereGeometry(0.32, 14, 12),
    earGeo: new THREE.SphereGeometry(0.068, 7, 6),
    hpRailGeo: new THREE.TorusGeometry(0.342, 0.022, 6, 16, Math.PI * 1.04),
    hpBandGeo: new THREE.TorusGeometry(0.352, 0.042, 7, 18, Math.PI * 0.72),
    earCushionGeo: new THREE.CylinderGeometry(0.125, 0.125, 0.055, 12),
    earShellGeo: new THREE.CylinderGeometry(0.105, 0.118, 0.062, 12),
    earRimGeo: new THREE.TorusGeometry(0.082, 0.016, 5, 12),
    earDotGeo: new THREE.CylinderGeometry(0.046, 0.046, 0.022, 10),
    eyeGeo: new THREE.SphereGeometry(0.048, 8, 8),
    catchGeo: new THREE.SphereGeometry(0.017, 5, 5),
    browGeo: new THREE.CapsuleGeometry(0.012, 0.055, 3, 5),
    blushGeo: new THREE.CircleGeometry(0.046, 8),
    smileGeo: new THREE.TorusGeometry(0.068, 0.016, 5, 10, Math.PI),
    happyMouthGeo: new THREE.CircleGeometry(0.098, 10, Math.PI, Math.PI),
    tongueGeo: new THREE.CircleGeometry(0.048, 7, Math.PI, Math.PI),
    xBarGeo: new THREE.BoxGeometry(0.088, 0.022, 0.018),
    frownGeo: new THREE.TorusGeometry(0.055, 0.014, 5, 8, Math.PI),
    darkTrimMat: new THREE.MeshLambertMaterial({ color: 0x11172a }),
    outlineMat: new THREE.MeshBasicMaterial({ color: 0x050814, side: THREE.BackSide }),
    cushionMat: new THREE.MeshLambertMaterial({ color: 0x1b2236 }),
    eyeMat: new THREE.MeshBasicMaterial({ color: 0x050814 }),
    catchlightMat: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    blushMat: new THREE.MeshBasicMaterial({
      color: 0xff8fa3,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
    mouthInnerMat: new THREE.MeshBasicMaterial({ color: 0xd9182b, side: THREE.DoubleSide }),
    tongueMat: new THREE.MeshBasicMaterial({ color: 0xff7b93, side: THREE.DoubleSide }),
  };
  return _sharedStickmanAssets;
}

/** Composite multi-part stylized 3D TV game-show mascot with pooled shared geometries/materials for smooth 50-player performance */
export function buildStickman3D(
  colorHex: string,
  accentHex: string,
  shadowTex: THREE.CanvasTexture,
  phaseOffset: number
): StickmanRig {
  const s = getSharedStickmanAssets();
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const originalColor = new THREE.Color(colorHex);
  const originalAccent = new THREE.Color(accentHex);

  // Only color-mutable materials are created per rig (disposed in rig.dispose())
  const bodyMat = new THREE.MeshLambertMaterial({ color: originalColor.clone() });
  const limbMat = new THREE.MeshLambertMaterial({ color: originalAccent.clone() });
  const headMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const bandMat = new THREE.MeshLambertMaterial({ color: originalColor.clone() });
  const whiteTrimMat = new THREE.MeshLambertMaterial({ color: 0xf7f9ff });
  const goldAccentMat = new THREE.MeshLambertMaterial({
    color: 0xffd600,
    emissive: 0x7a5900,
    emissiveIntensity: 0.25,
  });
  const shoeUpperMat = new THREE.MeshLambertMaterial({ color: originalColor.clone() });
  const earcupGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd600 });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.6,
  });

  // Floor contact shadow (shared texture - do NOT dispose shadowTex)
  const shadow = new THREE.Mesh(s.shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  group.add(shadow);

  // Legs pivoted at hips (y = 0.68) with sculpted chunky sneakers grounded at y = 0.0
  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.68, 0);

    const legCap = new THREE.Mesh(s.legGeo, limbMat);
    legCap.position.y = -0.255;
    legPivot.add(legCap);

    const sock = new THREE.Mesh(s.sockGeo, whiteTrimMat);
    sock.position.y = -0.51;
    legPivot.add(sock);

    const sole = new THREE.Mesh(s.soleGeo, whiteTrimMat);
    sole.position.set(0, -0.6525, 0.055);
    legPivot.add(sole);

    const upper = new THREE.Mesh(s.upperGeo, shoeUpperMat);
    upper.position.set(0, -0.585, 0.02);
    legPivot.add(upper);

    const toe = new THREE.Mesh(s.toeGeo, whiteTrimMat);
    toe.scale.set(0.98, 0.65, 0.95);
    toe.position.set(0, -0.59, 0.13);
    legPivot.add(toe);

    const heel = new THREE.Mesh(s.heelGeo, s.darkTrimMat);
    heel.position.set(0, -0.585, -0.09);
    legPivot.add(heel);

    return legPivot;
  };
  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  bodyGroup.add(leftLeg, rightLeg);

  // Rounded sporty jersey torso (only torso casts dynamic shadow to cut shadow draw calls 6x!)
  const torso = new THREE.Mesh(s.torsoGeo, bodyMat);
  torso.position.y = 0.96;
  torso.scale.set(1.06, 1.0, 0.88);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const torsoOutline = new THREE.Mesh(s.torsoGeo, s.outlineMat);
  torsoOutline.position.y = 0.96;
  torsoOutline.scale.set(1.13, 1.045, 0.95);
  bodyGroup.add(torsoOutline);

  const neck = new THREE.Mesh(s.neckGeo, headMat);
  neck.position.y = 1.29;
  bodyGroup.add(neck);

  const collar = new THREE.Mesh(s.collarGeo, whiteTrimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.235;
  bodyGroup.add(collar);

  const chestStripe = new THREE.Mesh(s.chestStripeGeo, whiteTrimMat);
  chestStripe.position.y = 1.02;
  chestStripe.scale.set(1.06, 1.0, 0.88);
  bodyGroup.add(chestStripe);

  const chestBadge = new THREE.Mesh(s.chestBadgeGeo, goldAccentMat);
  chestBadge.rotation.x = Math.PI / 2;
  chestBadge.position.set(0.075, 1.09, 0.175);
  bodyGroup.add(chestBadge);

  const belt = new THREE.Mesh(s.beltGeo, s.darkTrimMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.88, 1.0);
  belt.position.y = 0.78;
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(s.buckleGeo, goldAccentMat);
  buckle.position.set(0, 0.78, 0.184);
  bodyGroup.add(buckle);

  const makeArm = (xOffset: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 1.15, 0);

    const shoulder = new THREE.Mesh(s.shoulderGeo, bodyMat);
    armPivot.add(shoulder);

    const armCap = new THREE.Mesh(s.armCapGeo, bodyMat);
    armCap.position.y = -0.21;
    armPivot.add(armCap);

    const wristband = new THREE.Mesh(s.wristGeo, whiteTrimMat);
    wristband.position.y = -0.4;
    armPivot.add(wristband);

    const hand = new THREE.Mesh(s.handGeo, headMat);
    hand.position.y = -0.485;
    armPivot.add(hand);

    return armPivot;
  };
  const leftArm = makeArm(-0.265);
  const rightArm = makeArm(0.265);
  leftArm.rotation.z = 0.09;
  rightArm.rotation.z = -0.09;
  bodyGroup.add(leftArm, rightArm);

  // Cute slightly wide glossy cartoon head
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.59;
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(s.headGeo, headMat);
  head.scale.set(1.05, 0.96, 1.0);
  headGroup.add(head);

  const headOutline = new THREE.Mesh(s.headGeo, s.outlineMat);
  headOutline.scale.set(1.115, 1.025, 1.065);
  headGroup.add(headOutline);

  const earL = new THREE.Mesh(s.earGeo, headMat);
  earL.position.set(-0.315, -0.04, 0.02);
  earL.scale.set(0.65, 0.95, 0.85);
  const earR = new THREE.Mesh(s.earGeo, headMat);
  earR.position.set(0.315, -0.04, 0.02);
  earR.scale.set(0.65, 0.95, 0.85);
  headGroup.add(earL, earR);

  // Musical-chairs themed sporty MINI DJ HEADPHONES
  const hpRail = new THREE.Mesh(s.hpRailGeo, s.darkTrimMat);
  hpRail.position.set(0, 0.02, 0);
  hpRail.rotation.z = -Math.PI * 0.02;
  headGroup.add(hpRail);

  const hpBand = new THREE.Mesh(s.hpBandGeo, bandMat);
  hpBand.position.set(0, 0.032, 0);
  hpBand.rotation.z = Math.PI * 0.14;
  headGroup.add(hpBand);

  for (const side of [-1, 1]) {
    const cup = new THREE.Group();
    cup.position.set(side * 0.345, 0.015, 0);
    cup.rotation.z = -side * Math.PI * 0.5;

    const foam = new THREE.Mesh(s.earCushionGeo, s.cushionMat);
    foam.position.y = -0.018;
    cup.add(foam);

    const shell = new THREE.Mesh(s.earShellGeo, bandMat);
    shell.position.y = 0.03;
    cup.add(shell);

    const rim = new THREE.Mesh(s.earRimGeo, whiteTrimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.062;
    cup.add(rim);

    const dot = new THREE.Mesh(s.earDotGeo, earcupGlowMat);
    dot.position.y = 0.06;
    cup.add(dot);

    headGroup.add(cup);
  }

  // Floating spinning 3D golden crown (shown for champion #1!)
  const crown = buildCrown3D();
  crown.position.set(0, 0.39, 0);
  crown.scale.setScalar(0.95);
  crown.visible = false;
  headGroup.add(crown);

  // Expressive glossy face (+Z)
  const eyeGroup = new THREE.Group();
  eyeGroup.position.set(0, 0, 0.305);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(s.eyeGeo, s.eyeMat);
    eye.scale.set(0.92, 1.28, 0.65);
    eye.position.set(side * 0.105, 0.025, 0);
    eyeGroup.add(eye);

    const catchDot = new THREE.Mesh(s.catchGeo, s.catchlightMat);
    catchDot.position.set(side * 0.105 + 0.016, 0.052, 0.024);
    eyeGroup.add(catchDot);

    const brow = new THREE.Mesh(s.browGeo, s.darkTrimMat);
    brow.position.set(side * 0.108, 0.115, -0.008);
    brow.rotation.z = Math.PI / 2 - side * 0.18;
    eyeGroup.add(brow);

    const blush = new THREE.Mesh(s.blushGeo, s.blushMat);
    blush.position.set(side * 0.168, -0.042, -0.022);
    blush.rotation.y = side * 0.42;
    blush.scale.set(1.25, 0.78, 1);
    eyeGroup.add(blush);
  }

  const normalSmile = new THREE.Mesh(s.smileGeo, s.eyeMat);
  normalSmile.position.set(0, -0.045, 0.022);
  normalSmile.rotation.z = Math.PI;

  const happyMouth = new THREE.Mesh(s.happyMouthGeo, s.mouthInnerMat);
  happyMouth.position.set(0, -0.036, 0.022);
  const tongue = new THREE.Mesh(s.tongueGeo, s.tongueMat);
  tongue.position.set(0, -0.036, 0.004);
  happyMouth.add(tongue);
  happyMouth.visible = false;

  eyeGroup.add(normalSmile, happyMouth);
  headGroup.add(eyeGroup);

  // Eliminated X eyes + flat frown
  const eliminatedEyes = new THREE.Group();
  eliminatedEyes.position.set(0, 0, 0.312);
  for (const sx of [-0.105, 0.105]) {
    const a = new THREE.Mesh(s.xBarGeo, s.eyeMat);
    a.position.set(sx, 0.03, 0);
    a.rotation.z = Math.PI / 4;
    const b = new THREE.Mesh(s.xBarGeo, s.eyeMat);
    b.position.set(sx, 0.03, 0);
    b.rotation.z = -Math.PI / 4;
    eliminatedEyes.add(a, b);
  }
  const frown = new THREE.Mesh(s.frownGeo, s.eyeMat);
  frown.position.set(0, -0.082, 0.012);
  eliminatedEyes.add(frown);
  eliminatedEyes.visible = false;
  headGroup.add(eliminatedEyes);

  // Floating yellow sticker name sprite
  const labelMat = new THREE.SpriteMaterial({
    transparent: true,
    depthTest: false,
  });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 2.48, 0);
  labelSprite.scale.set(1.9, 0.76, 1);
  labelSprite.renderOrder = 10;
  group.add(labelSprite);

  const perRigMaterials = [
    bodyMat,
    limbMat,
    headMat,
    bandMat,
    whiteTrimMat,
    goldAccentMat,
    shoeUpperMat,
    earcupGlowMat,
    shadowMat,
  ];

  const rig: StickmanRig = {
    group,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    labelSprite,
    labelMat,
    bodyMat,
    headMat,
    bandMat,
    eyeGroup,
    happyMouth,
    normalSmile,
    eliminatedEyes,
    crown,
    phaseOffset,
    lastLabelKey: '',
    originalColor,
    originalAccent,
    setLabel(name, statusText, statusColor, isSelf, prizeText) {
      const key = `${name}|${statusText ?? ''}|${statusColor}|${isSelf}|${prizeText ?? ''}`;
      if (key === rig.lastLabelKey) return;
      rig.lastLabelKey = key;
      const prevMap = rig.labelMat.map;
      rig.labelMat.map = createPlayerLabelTexture(name, statusText, statusColor, isSelf, prizeText);
      if (prizeText) {
        rig.labelSprite.position.y = 2.86;
        rig.labelSprite.scale.set(2.55, 0.96, 1);
      } else {
        rig.labelSprite.position.y = 2.48;
        rig.labelSprite.scale.set(1.95, statusText ? 0.78 : 0.5, 1);
      }
      rig.labelMat.needsUpdate = true;
      prevMap?.dispose();
    },
    setEliminated(elim) {
      if (elim) {
        bodyMat.color.setHex(0x8891a2);
        limbMat.color.setHex(0x5b6373);
        headMat.color.setHex(0xb8c0ce);
        bandMat.color.setHex(0x6d7585);
        shoeUpperMat.color.setHex(0x687285);
        whiteTrimMat.color.setHex(0xc8cfdc);
        goldAccentMat.color.setHex(0x8c93a3);
        goldAccentMat.emissiveIntensity = 0;
        earcupGlowMat.color.setHex(0x737b8c);
        eyeGroup.visible = false;
        eliminatedEyes.visible = true;
      } else {
        bodyMat.color.copy(originalColor);
        limbMat.color.copy(originalAccent);
        headMat.color.setHex(0xffffff);
        bandMat.color.copy(originalColor);
        shoeUpperMat.color.copy(originalColor);
        whiteTrimMat.color.setHex(0xf7f9ff);
        goldAccentMat.color.setHex(0xffd600);
        goldAccentMat.emissiveIntensity = 0.25;
        earcupGlowMat.color.setHex(0xffd600);
        eyeGroup.visible = true;
        eliminatedEyes.visible = false;
      }
    },
    setWinnerFace(happy, showCrown) {
      normalSmile.visible = !happy;
      happyMouth.visible = happy;
      crown.visible = showCrown;
    },
    dispose() {
      rig.labelMat.map?.dispose();
      rig.labelMat.dispose();
      perRigMaterials.forEach((m) => m.dispose());
      // Dispose crown's own geometries & materials (crown is built per rig)
      const crownGeos = new Set<THREE.BufferGeometry>();
      const crownMats = new Set<THREE.Material>();
      crown.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          crownGeos.add(obj.geometry);
          const objMats = Array.isArray(obj.material) ? obj.material : [obj.material];
          objMats.forEach((m) => crownMats.add(m));
        }
      });
      crownGeos.forEach((g) => g.dispose());
      crownMats.forEach((m) => m.dispose());
    },
  };

  return rig;
}
