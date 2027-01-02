import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  AVATAR_BOTTOM_COLORS,
  AVATAR_HAIR_COLORS,
  AVATAR_OUTFIT_COLORS,
  AVATAR_SHOE_COLORS,
  AVATAR_SKINS,
  type AvatarConfig,
} from '../shared/avatar.ts';
import { createPlayerLabelTexture } from './studioSceneHelpers.ts';

// ---------------- SHARED TEXTURE CACHES ----------------
const faceTextureCache = new Map<string, THREE.CanvasTexture>();
const hairTextureCache = new Map<string, THREE.CanvasTexture>();
const patternTextureCache = new Map<string, THREE.CanvasTexture>();

function hexLuminance(hex: string): number {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

/**
 * Rich silky vertical-strand hair texture with subtle darker root, luminous mid-strand gloss,
 * and crisp micro-strand striations so even dark black/brown hair reads cleanly with depth.
 */
function getHairTexture(hex: string): THREE.CanvasTexture {
  const key = `hairV3|${hex}`;
  const cached = hairTextureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const base = new THREE.Color(hex);
  const isDark = hexLuminance(hex) < 0.14;
  const liftedBase = isDark ? base.clone().lerp(new THREE.Color('#424a5e'), 0.22) : base.clone();
  const dark = liftedBase.clone().multiplyScalar(0.76);
  const bright = liftedBase.clone().lerp(new THREE.Color('#ffffff'), isDark ? 0.26 : 0.22);

  // Smooth natural vertical gradient (canvas y=0 is v=1 tip, y=H is v=0 root)
  const vGrad = ctx.createLinearGradient(0, 0, 0, H);
  vGrad.addColorStop(0.0, `#${dark.getHexString()}`);
  vGrad.addColorStop(0.28, `#${liftedBase.getHexString()}`);
  vGrad.addColorStop(0.62, `#${bright.getHexString()}`);
  vGrad.addColorStop(0.86, `#${liftedBase.getHexString()}`);
  vGrad.addColorStop(1.0, `#${dark.getHexString()}`);
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, W, H);

  // Crisp silky vertical hair fiber striations
  for (let x = 0; x < W; x += 2) {
    const w = Math.sin(x * 0.55) * 0.55 + Math.cos(x * 0.21) * 0.45;
    if (w > 0.12) {
      ctx.fillStyle = `rgba(255,255,255,${0.05 + w * (isDark ? 0.1 : 0.08)})`;
      ctx.fillRect(x, 0, 1.5, H);
    } else if (w < -0.18) {
      ctx.fillStyle = `rgba(0,0,0,${0.06 + Math.abs(w) * 0.09})`;
      ctx.fillRect(x, 0, 1.5, H);
    }
  }

  // Soft diffused vertical sheen band (no harsh plastic ring)
  const sheenY = H * 0.54;
  const sheenGrad = ctx.createLinearGradient(0, sheenY - 40, 0, sheenY + 40);
  sheenGrad.addColorStop(0, 'rgba(255,255,255,0)');
  sheenGrad.addColorStop(0.5, isDark ? 'rgba(220,232,255,0.22)' : 'rgba(255,255,255,0.2)');
  sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, sheenY - 40, W, 80);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  hairTextureCache.set(key, tex);
  return tex;
}

/**
 * Clean velvety vertical-strand hair texture for sculpted crown cap & back curtain shell.
 * Gently lifted for dark hair shades so hair parts, waves, and fades never crush to solid black.
 */
function getHairBaseTexture(hex: string): THREE.CanvasTexture {
  const key = `hairBaseV3|${hex}`;
  const cached = hairTextureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const raw = new THREE.Color(hex);
  const isDark = hexLuminance(hex) < 0.14;
  const base = isDark ? raw.clone().lerp(new THREE.Color('#3f4659'), 0.2) : raw.clone();
  const dark = base.clone().multiplyScalar(0.8);
  const gloss = base.clone().lerp(new THREE.Color('#ffffff'), isDark ? 0.16 : 0.14);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `#${gloss.getHexString()}`);
  g.addColorStop(0.45, `#${base.getHexString()}`);
  g.addColorStop(1, `#${dark.getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  for (let x = 0; x < W; x += 2) {
    const w = Math.sin(x * 0.5) * 0.6 + Math.cos(x * 0.19) * 0.4;
    if (w > 0.1) {
      ctx.fillStyle = `rgba(255,255,255,${isDark ? 0.09 : 0.07})`;
      ctx.fillRect(x, 0, 1.4, H);
    } else if (w < -0.2) {
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      ctx.fillRect(x, 0, 1.4, H);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  hairTextureCache.set(key, tex);
  return tex;
}

/**
 * Fresh barbershop skin-to-hair gradient fade texture (for Taper Fade, Low Fade, French Crop, Two Block!)
 */
function getFadeScalpTexture(hairHex: string, skinHex: string, level: 'low' | 'mid'): THREE.CanvasTexture {
  const key = `fade|${hairHex}|${skinHex}|${level}`;
  const cached = hairTextureCache.get(key);
  if (cached) return cached;

  const W = 128;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (level === 'low') {
    g.addColorStop(0.0, hairHex);
    g.addColorStop(0.62, hairHex);
    g.addColorStop(0.88, skinHex);
    g.addColorStop(1.0, skinHex);
  } else {
    g.addColorStop(0.0, hairHex);
    g.addColorStop(0.42, hairHex);
    g.addColorStop(0.76, skinHex);
    g.addColorStop(1.0, skinHex);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Fine subtle buzz-cut texture stipple inside the fade zone
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = Math.floor(H * 0.4); y < H * 0.85; y += 3) {
    for (let x = (y % 2) * 2; x < W; x += 5) {
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  hairTextureCache.set(key, tex);
  return tex;
}

/**
 * 10 crisp clothing motif / pattern CanvasTextures applied seamlessly to torso & sleeves.
 */
function getPatternTexture(patternId: number, baseHex: string): THREE.CanvasTexture {
  const key = `pat|${patternId}|${baseHex}`;
  const cached = patternTextureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  const isLight = hexLuminance(baseHex) > 0.56;
  const accent = isLight ? 'rgba(20, 28, 48, 0.78)' : 'rgba(255, 255, 255, 0.85)';
  const accentSoft = isLight ? 'rgba(20, 28, 48, 0.28)' : 'rgba(255, 255, 255, 0.32)';

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);

  // Subtle fabric micro-weave so even Polos feels rich & tactile
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < S; y += 6) ctx.fillRect(0, y, S, 2);

  if (patternId === 1) {
    // Horizontal stripes
    ctx.fillStyle = accent;
    for (let y = 20; y < S; y += 44) ctx.fillRect(0, y, S, 16);
  } else if (patternId === 2) {
    // Vertical stripes
    ctx.fillStyle = accent;
    for (let x = 16; x < S; x += 36) ctx.fillRect(x, 0, 12, S);
  } else if (patternId === 3) {
    // Classic tartan flannel plaid
    ctx.fillStyle = accentSoft;
    for (let x = 0; x < S; x += 64) ctx.fillRect(x, 0, 22, S);
    for (let y = 0; y < S; y += 64) ctx.fillRect(0, y, S, 22);
    ctx.fillStyle = accent;
    for (let x = 44; x < S; x += 64) ctx.fillRect(x, 0, 4, S);
    for (let y = 44; y < S; y += 64) ctx.fillRect(0, y, S, 4);
  } else if (patternId === 4) {
    // Polkadot
    ctx.fillStyle = accent;
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 6; col++) {
        const px = col * 48 + (row % 2 === 0 ? 12 : 36);
        const py = row * 44 + 18;
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (patternId === 5) {
    // Stars pattern
    ctx.fillStyle = '#FFD600';
    ctx.strokeStyle = '#050814';
    ctx.lineWidth = 3;
    const pts = [
      [48, 52, 22], [186, 60, 18], [122, 134, 26], [42, 200, 18], [204, 198, 22],
    ];
    for (const [cx, cy, r] of pts) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
        else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (patternId === 6) {
    // Streetwear flames rising from hem
    const fg = ctx.createLinearGradient(0, S, 0, S * 0.25);
    fg.addColorStop(0, '#FFF176');
    fg.addColorStop(0.5, '#FF9100');
    fg.addColorStop(1, '#FF1744');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(0, S);
    for (let x = 0; x <= S; x += 32) {
      const peak = S * (0.28 + ((x / 32) % 2 === 0 ? 0.05 : 0.22));
      ctx.quadraticCurveTo(x + 12, peak, x + 32, S * 0.72);
    }
    ctx.lineTo(S, S);
    ctx.closePath();
    ctx.fill();
  } else if (patternId === 7) {
    // Vibrant Tie-Dye swirls
    const blobs: Array<[number, number, number, string]> = [
      [64, 64, 110, '#FF6EC7'],
      [196, 80, 105, '#00E5FF'],
      [120, 190, 118, '#FFD600'],
      [220, 210, 90, '#A78BFA'],
    ];
    for (const [bx, by, r, col] of blobs) {
      const g = ctx.createRadialGradient(bx, by, 8, bx, by, r);
      g.addColorStop(0, col);
      g.addColorStop(1, `${col}00`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
    }
  } else if (patternId === 8) {
    // Stylish Camouflage
    const shades = ['#2F3D29', '#5A6E4C', '#9C8B67', '#1E261C'];
    const patches: Array<[number, number, number, number, number]> = [
      [40, 40, 62, 34, 0], [160, 32, 70, 38, 1], [100, 115, 76, 40, 2],
      [210, 128, 56, 42, 3], [38, 190, 68, 36, 1], [162, 208, 72, 36, 0],
      [96, 240, 50, 28, 3], [220, 50, 42, 28, 2],
    ];
    for (const [x, y, rx, ry, si] of patches) {
      ctx.fillStyle = shades[si];
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, si * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (patternId === 9) {
    // Electric Neon Lightning Bolts
    ctx.fillStyle = '#00F0FF';
    ctx.strokeStyle = '#050814';
    ctx.lineWidth = 4;
    const drawBolt = (ox: number, oy: number, sc: number) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.moveTo(10, -40);
      ctx.lineTo(-22, 6);
      ctx.lineTo(-2, 6);
      ctx.lineTo(-14, 44);
      ctx.lineTo(24, -4);
      ctx.lineTo(4, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawBolt(68, 86, 1.0);
    drawBolt(186, 152, 0.92);
    drawBolt(94, 212, 0.72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  patternTextureCache.set(key, tex);
  return tex;
}

/**
 * Seamless 1024×512 equirectangular anime/Zepeto head & face texture (14 expressions: 10 cowo + 10 cewe!).
 */
function getFaceTexture(
  faceId: number,
  skinHex: string,
  blushHex: string,
  hairHex: string,
  isGirl: boolean
): THREE.CanvasTexture {
  const key = `v3|${faceId}|${skinHex}|${blushHex}|${hairHex}|${isGirl ? 'f' : 'm'}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, W, H);

  const cx = 512;
  const eyeY = 260;
  const eyeSep = 54;
  const leftX = cx - eyeSep;
  const rightX = cx + eyeSep;
  const mouthY = 328;

  // Soft warm forehead/cheek ambient highlight
  const faceGlow = ctx.createRadialGradient(cx, 250, 20, cx, 260, 175);
  faceGlow.addColorStop(0, 'rgba(255,255,255,0.16)');
  faceGlow.addColorStop(0.65, 'rgba(255,220,210,0.03)');
  faceGlow.addColorStop(1, 'rgba(0,0,0,0.07)');
  ctx.fillStyle = faceGlow;
  ctx.fillRect(0, 0, W, H);

  const drawBlush = (strength = 0.5) => {
    for (const bx of [leftX - 24, rightX + 24]) {
      const g = ctx.createRadialGradient(bx, eyeY + 42, 4, bx, eyeY + 42, 34);
      g.addColorStop(0, blushHex);
      g.addColorStop(1, 'rgba(255,160,180,0)');
      ctx.save();
      ctx.globalAlpha = strength;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(bx, eyeY + 42, 34, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (isGirl || strength >= 0.52) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.beginPath();
        ctx.ellipse(bx + (bx < cx ? 5 : -5), eyeY + 37, 5, 3, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  const drawEye = (
    ex: number,
    ey: number,
    opts: {
      w?: number;
      h?: number;
      irisTop?: string;
      irisBottom?: string;
      lookX?: number;
      lookY?: number;
      lashFlick?: boolean;
      fierce?: boolean;
      heart?: boolean;
      star?: boolean;
      halfLid?: boolean;
    } = {}
  ) => {
    const w = opts.w ?? 25;
    const h = opts.h ?? (isGirl ? 29 : 23);
    const irisTop = opts.irisTop ?? (isGirl ? '#2B1B40' : '#182442');
    const irisBottom = opts.irisBottom ?? (isGirl ? '#A855F7' : '#38BDF8');
    const lx = opts.lookX ?? 0;
    const ly = opts.lookY ?? 2;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, w, h, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, w, h, 0, 0, Math.PI * 2);
    ctx.clip();

    const scleraShadow = ctx.createLinearGradient(ex, ey - h, ex, ey + 6);
    scleraShadow.addColorStop(0, 'rgba(72,65,110,0.34)');
    scleraShadow.addColorStop(1, 'rgba(72,65,110,0)');
    ctx.fillStyle = scleraShadow;
    ctx.fillRect(ex - w - 2, ey - h - 2, w * 2 + 4, h + 12);

    const irW = w * 0.78;
    const irH = h * 0.88;
    const ix = ex + lx;
    const iy = ey + ly;
    const irisGrad = ctx.createLinearGradient(ix, iy - irH, ix, iy + irH);
    irisGrad.addColorStop(0, irisTop);
    irisGrad.addColorStop(0.55, irisTop);
    irisGrad.addColorStop(1, irisBottom);
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ix, iy, irW, irH, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = irisBottom;
    ctx.beginPath();
    ctx.ellipse(ix, iy + irH * 0.42, irW * 0.7, irH * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#0B0B14';
    ctx.beginPath();
    ctx.ellipse(ix, iy - 1, irW * 0.48, irH * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (opts.star) {
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? 11 : 4;
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) ctx.moveTo(ix + Math.cos(a) * r, iy + Math.sin(a) * r);
        else ctx.lineTo(ix + Math.cos(a) * r, iy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    } else if (opts.heart) {
      ctx.fillStyle = '#FF5EA8';
      ctx.beginPath();
      ctx.moveTo(ix, iy + 8);
      ctx.bezierCurveTo(ix - 12, iy, ix - 11, iy - 11, ix, iy - 4);
      ctx.bezierCurveTo(ix + 11, iy - 11, ix + 12, iy, ix, iy + 8);
      ctx.fill();
    }

    // Crisp multi-catchlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(ix - irW * 0.36, iy - irH * 0.32, irW * 0.32, irH * 0.25, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ix + irW * 0.38, iy + irH * 0.24, irW * 0.14, 0, Math.PI * 2);
    ctx.fill();

    if (opts.halfLid) {
      ctx.fillStyle = skinHex;
      ctx.fillRect(ex - w - 2, ey - h - 2, w * 2 + 4, h * 0.85);
    }
    ctx.restore();

    // Thick upper lash line
    ctx.strokeStyle = '#18131E';
    ctx.lineCap = 'round';
    ctx.lineWidth = isGirl ? 8.5 : 7.5;
    ctx.beginPath();
    if (opts.fierce) {
      const dir = ex < cx ? 1 : -1;
      ctx.moveTo(ex - w - 2, ey - (dir > 0 ? 4 : -4));
      ctx.quadraticCurveTo(ex, ey - h - 4, ex + w + 2, ey + (dir > 0 ? -2 : 4));
    } else if (opts.halfLid) {
      ctx.moveTo(ex - w - 2, ey - 3);
      ctx.quadraticCurveTo(ex, ey - 9, ex + w + 2, ey - 2);
    } else {
      ctx.ellipse(ex, ey + 1, w + 1.5, h + 1, 0, Math.PI * 1.04, Math.PI * 1.96);
    }
    ctx.stroke();

    if (opts.lashFlick ?? isGirl) {
      const side = ex < cx ? -1 : 1;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(ex + side * (w - 1), ey - h * 0.38);
      ctx.lineTo(ex + side * (w + 11), ey - h * 0.65);
      ctx.moveTo(ex + side * (w + 1), ey - h * 0.08);
      ctx.lineTo(ex + side * (w + 9), ey - h * 0.22);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(42,26,36,0.42)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 1, w * 0.85, h * 0.94, 0, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();
    ctx.restore();
  };

  const drawBrow = (
    bx: number,
    by: number,
    side: -1 | 1,
    tilt = 0,
    thickness = isGirl ? 4.8 : 7.0
  ) => {
    ctx.save();
    ctx.strokeStyle = hairHex === '#CBD5E1' || hairHex === '#F1F5F9' || hairHex === '#E8BE5A' ? '#47362A' : '#1E1622';
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 19 * side, by + tilt);
    ctx.quadraticCurveTo(bx, by - 8, bx + 20 * side, by - tilt * 0.6);
    ctx.stroke();
    ctx.restore();
  };

  // Subtle painted nose shadow (pairs with sculpted 3D button nose!)
  ctx.fillStyle = 'rgba(130, 68, 56, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, 296, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (faceId) {
    case 1: // Bintang (UNISEX)
      drawBlush(0.55);
      drawBrow(leftX, eyeY - 42, -1, -4, 4.8);
      drawBrow(rightX, eyeY - 42, 1, -4, 4.8);
      drawEye(leftX, eyeY, { w: 26, h: 30, irisTop: '#1E1B4B', irisBottom: '#FACC15', star: true });
      drawEye(rightX, eyeY, { w: 26, h: 30, irisTop: '#1E1B4B', irisBottom: '#FACC15', star: true });
      ctx.fillStyle = '#FF5D7A';
      ctx.strokeStyle = '#5B1F2E';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(cx, mouthY - 2, 18, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 2: // Chill closed happy eyes (UNISEX)
      drawBlush(0.4);
      drawBrow(leftX, eyeY - 38, -1, 0, 5.2);
      drawBrow(rightX, eyeY - 38, 1, 0, 5.2);
      ctx.strokeStyle = '#1C1622';
      ctx.lineWidth = 6.5;
      for (const ex of [leftX, rightX]) {
        ctx.beginPath();
        ctx.moveTo(ex - 20, eyeY + 5);
        ctx.quadraticCurveTo(ex, eyeY + 18, ex + 20, eyeY + 5);
        ctx.stroke();
      }
      ctx.strokeStyle = '#6E353A';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(cx, mouthY - 6, 15, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();
      break;
    case 3: // Kaget (UNISEX)
      drawBlush(0.45);
      drawBrow(leftX, eyeY - 48, -1, -5, 5.2);
      drawBrow(rightX, eyeY - 48, 1, -5, 5.2);
      drawEye(leftX, eyeY, { w: 24, h: 28, irisTop: '#1E293B', irisBottom: '#38BDF8' });
      drawEye(rightX, eyeY, { w: 24, h: 28, irisTop: '#1E293B', irisBottom: '#38BDF8' });
      ctx.fillStyle = '#F25C78';
      ctx.strokeStyle = '#5B1F2E';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 5, 11, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 4: // Santai (UNISEX)
      drawBlush(0.28);
      drawBrow(leftX, eyeY - 36, -1, 0, 5.8);
      drawBrow(rightX, eyeY - 36, 1, 0, 5.8);
      drawEye(leftX, eyeY, { w: 24, h: 23, irisTop: '#1B3A4B', irisBottom: '#2DD4BF', halfLid: true, lashFlick: false });
      drawEye(rightX, eyeY, { w: 24, h: 23, irisTop: '#1B3A4B', irisBottom: '#2DD4BF', halfLid: true, lashFlick: false });
      ctx.strokeStyle = '#5A2E2E';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(cx - 16, mouthY + 3);
      ctx.quadraticCurveTo(cx, mouthY + 8, cx + 16, mouthY + 2);
      ctx.stroke();
      break;
    case 5: // Fokus (UNISEX)
      drawBlush(0.2);
      drawBrow(leftX, eyeY - 37, -1, 6, 6.2);
      drawBrow(rightX, eyeY - 37, 1, 6, 6.2);
      drawEye(leftX, eyeY + 1, { w: 24, h: 22, irisTop: '#231942', irisBottom: '#818CF8', lashFlick: isGirl });
      drawEye(rightX, eyeY + 1, { w: 24, h: 22, irisTop: '#231942', irisBottom: '#818CF8', lashFlick: isGirl });
      ctx.strokeStyle = '#522A2A';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(cx - 14, mouthY + 4);
      ctx.lineTo(cx + 14, mouthY + 4);
      ctx.stroke();
      break;
    case 6: // Cool Smirk (COWO)
      drawBlush(0.18);
      drawBrow(leftX, eyeY - 38, -1, 5, 7.2);
      drawBrow(rightX, eyeY - 38, 1, 5, 7.2);
      drawEye(leftX, eyeY + 2, { w: 24, h: 21, irisTop: '#16213E', irisBottom: '#38BDF8', lashFlick: false, fierce: true });
      drawEye(rightX, eyeY + 2, { w: 24, h: 21, irisTop: '#16213E', irisBottom: '#38BDF8', lashFlick: false, fierce: true });
      ctx.strokeStyle = '#522A2A';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(cx - 18, mouthY + 3);
      ctx.quadraticCurveTo(cx + 4, mouthY + 10, cx + 22, mouthY - 5);
      ctx.stroke();
      break;
    case 7: // Garang (COWO)
      drawBlush(0.1);
      drawBrow(leftX, eyeY - 35, -1, 11, 7.8);
      drawBrow(rightX, eyeY - 35, 1, 11, 7.8);
      drawEye(leftX, eyeY + 2, { w: 25, h: 21, irisTop: '#1C1427', irisBottom: '#FB7185', lashFlick: false, fierce: true });
      drawEye(rightX, eyeY + 2, { w: 25, h: 21, irisTop: '#1C1427', irisBottom: '#FB7185', lashFlick: false, fierce: true });
      ctx.strokeStyle = '#3F1F20';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(cx - 20, mouthY + 5);
      ctx.quadraticCurveTo(cx, mouthY - 4, cx + 22, mouthY + 3);
      ctx.stroke();
      break;
    case 8: // Swag (COWO)
      drawBlush(0.16);
      drawBrow(leftX, eyeY - 40, -1, -3, 7.0);
      drawBrow(rightX, eyeY - 36, 1, 6, 7.0);
      drawEye(leftX, eyeY + 2, { w: 24, h: 20, irisTop: '#14213D', irisBottom: '#22C55E', lashFlick: false, halfLid: true });
      drawEye(rightX, eyeY + 2, { w: 24, h: 20, irisTop: '#14213D', irisBottom: '#22C55E', lashFlick: false, halfLid: true });
      ctx.strokeStyle = '#4A2225';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(cx - 16, mouthY + 5);
      ctx.quadraticCurveTo(cx + 8, mouthY + 12, cx + 24, mouthY - 6);
      ctx.stroke();
      break;
    case 9: // Kalem (COWO)
      drawBlush(0.24);
      drawBrow(leftX, eyeY - 39, -1, 1, 6.2);
      drawBrow(rightX, eyeY - 39, 1, 1, 6.2);
      drawEye(leftX, eyeY + 1, { w: 24, h: 22, irisTop: '#2D1E17', irisBottom: '#D97706', lashFlick: false });
      drawEye(rightX, eyeY + 1, { w: 24, h: 22, irisTop: '#2D1E17', irisBottom: '#D97706', lashFlick: false });
      ctx.strokeStyle = '#5B2E2E';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(cx, mouthY - 6, 16, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      break;
    case 10: // Manis (CEWE)
      drawBlush(0.6);
      drawBrow(leftX, eyeY - 42, -1, -2, 4.5);
      drawBrow(rightX, eyeY - 42, 1, -2, 4.5);
      drawEye(leftX, eyeY, { w: 26, h: 30, irisTop: '#331D3A', irisBottom: '#F472B6', lashFlick: true });
      drawEye(rightX, eyeY, { w: 26, h: 30, irisTop: '#331D3A', irisBottom: '#F472B6', lashFlick: true });
      ctx.fillStyle = 'rgba(244,114,142,0.58)';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 3, 16, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#73303E';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(cx, mouthY - 5, 16, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
      break;
    case 11: // Kedip (CEWE)
      drawBlush(0.58);
      drawBrow(leftX, eyeY - 40, -1, -2, 4.6);
      drawBrow(rightX, eyeY - 40, 1, 2, 4.6);
      drawEye(leftX, eyeY, { w: 25, h: 29, irisTop: '#2E143B', irisBottom: '#FF79C6', lashFlick: true });
      ctx.strokeStyle = '#18131E';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(rightX - 23, eyeY + 6);
      ctx.quadraticCurveTo(rightX, eyeY - 12, rightX + 24, eyeY + 5);
      ctx.stroke();
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(rightX + 20, eyeY + 3);
      ctx.lineTo(rightX + 31, eyeY - 4);
      ctx.stroke();
      ctx.fillStyle = '#F25C78';
      ctx.strokeStyle = '#5E2430';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx - 18, mouthY - 2);
      ctx.quadraticCurveTo(cx, mouthY + 26, cx + 18, mouthY - 2);
      ctx.quadraticCurveTo(cx, mouthY + 4, cx - 18, mouthY - 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 12: // Kawaii :3 (CEWE)
      drawBlush(0.72);
      drawBrow(leftX, eyeY - 42, -1, -3, 4.4);
      drawBrow(rightX, eyeY - 42, 1, -3, 4.4);
      drawEye(leftX, eyeY, { w: 27, h: 31, irisTop: '#2E1848', irisBottom: '#C084FC', lashFlick: true });
      drawEye(rightX, eyeY, { w: 27, h: 31, irisTop: '#2E1848', irisBottom: '#C084FC', lashFlick: true });
      ctx.strokeStyle = '#6B2C3E';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx - 20, mouthY);
      ctx.quadraticCurveTo(cx - 10, mouthY + 13, cx, mouthY + 1);
      ctx.quadraticCurveTo(cx + 10, mouthY + 13, cx + 20, mouthY);
      ctx.stroke();
      break;
    case 13: // Hati Pink (CEWE)
      drawBlush(0.76);
      drawBrow(leftX, eyeY - 42, -1, -3, 4.4);
      drawBrow(rightX, eyeY - 42, 1, -3, 4.4);
      drawEye(leftX, eyeY, { w: 27, h: 30, irisTop: '#4A154B', irisBottom: '#FF6BA8', lashFlick: true, heart: true });
      drawEye(rightX, eyeY, { w: 27, h: 30, irisTop: '#4A154B', irisBottom: '#FF6BA8', lashFlick: true, heart: true });
      ctx.fillStyle = '#FF5D7A';
      ctx.strokeStyle = '#5B1F2E';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(cx, mouthY - 2, 17, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    default: // 0: Ceria (UNISEX)
      drawBlush(0.46);
      drawBrow(leftX, eyeY - 40, -1, -2, isGirl ? 4.8 : 6.4);
      drawBrow(rightX, eyeY - 40, 1, -2, isGirl ? 4.8 : 6.4);
      drawEye(leftX, eyeY, { w: 25, h: 27, irisTop: '#1E2438', irisBottom: '#60A5FA', lashFlick: isGirl });
      drawEye(rightX, eyeY, { w: 25, h: 27, irisTop: '#1E2438', irisBottom: '#60A5FA', lashFlick: isGirl });
      ctx.fillStyle = '#F25C78';
      ctx.strokeStyle = '#4B1D28';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(cx, mouthY - 2, 18, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 11, mouthY - 2, 22, 5);
      break;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

/**
 * Builds a CLOSED, WATERTIGHT, flat-arched silky hair ribbon blade along a 3D spline.
 * Includes closed root & tip caps so NO hollow black openings can ever appear from any camera angle.
 */
function buildHairRibbonGeometry(
  pts: THREE.Vector3[],
  widthStart: number,
  widthEnd: number,
  thicknessStart: number,
  thicknessEnd: number,
  tubularSegs = 14,
  radialSegs = 10,
  outDirHint?: THREE.Vector3,
  rootTaper = 0.62
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const prevTangent = new THREE.Vector3();
  const center = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const nrmVec = new THREE.Vector3();
  const rotAxis = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const v = new THREE.Vector3();

  curve.getPointAt(0, center);
  curve.getTangentAt(0, prevTangent).normalize();
  if (outDirHint && outDirHint.lengthSq() > 0.001) {
    nrmVec.copy(outDirHint).normalize();
  } else {
    nrmVec.copy(center).normalize();
    if (nrmVec.lengthSq() < 0.001) nrmVec.set(0, 0, 1);
  }
  sideVec.crossVectors(nrmVec, prevTangent);
  if (sideVec.lengthSq() < 0.001) sideVec.set(1, 0, 0);
  sideVec.normalize();
  nrmVec.crossVectors(prevTangent, sideVec).normalize();

  let startCenterIdx = 0;
  let endCenterIdx = 0;
  const startCenterPos = new THREE.Vector3();
  const endCenterPos = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    curve.getTangentAt(t, tangent).normalize();
    if (i === 0) startCenterPos.copy(center);
    if (i === tubularSegs) endCenterPos.copy(center);

    // Parallel-Transport frame: zero twisting / bowtie flips on sharp C-curls & waves
    if (i > 0) {
      const dot = THREE.MathUtils.clamp(prevTangent.dot(tangent), -1, 1);
      if (dot < 0.99999) {
        rotAxis.crossVectors(prevTangent, tangent);
        if (rotAxis.lengthSq() > 0.00001) {
          rotAxis.normalize();
          quat.setFromAxisAngle(rotAxis, Math.acos(dot));
          sideVec.applyQuaternion(quat).normalize();
          nrmVec.crossVectors(tangent, sideVec).normalize();
        }
      }
      prevTangent.copy(tangent);
    }

    // Sleek root-blend -> full body -> fine feathery tapered tip
    const widthProfile =
      t < 0.18
        ? rootTaper + (t / 0.18) * (1 - rootTaper)
        : Math.pow(Math.max(0, 1 - (t - 0.18) / 0.82), 0.78);
    const w = Math.max(0.005, widthEnd + (widthStart - widthEnd) * widthProfile);
    const th = Math.max(0.004, thicknessEnd + (thicknessStart - thicknessEnd) * widthProfile);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Slight outward crest arch so each blade reads silky and flat rather than tubular
      const arch = (1 - ca * ca) * th * 0.28;
      v.copy(center)
        .addScaledVector(sideVec, ca * w)
        .addScaledVector(nrmVec, sa * th + arch);
      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Watertight root cap (i=0) & tip cap (i=tubularSegs) — eliminates hollow dark ends
  startCenterIdx = positions.length / 3;
  positions.push(startCenterPos.x, startCenterPos.y, startCenterPos.z);
  uvs.push(0.5, 0);
  endCenterIdx = positions.length / 3;
  positions.push(endCenterPos.x, endCenterPos.y, endCenterPos.z);
  uvs.push(0.5, 1);

  const endRow = tubularSegs * stride;
  for (let j = 0; j < radialSegs; j++) {
    indices.push(startCenterIdx, j + 1, j);
    indices.push(endCenterIdx, endRow + j, endRow + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an anatomical sculpted skull hair cap whose front edge stops cleanly at a custom
 * hairline curve thetaMax(phi) — so forehead & eyebrows stay 100% open and bright (NO black helmet!).
 */
function buildHairCapGeometry(opts: {
  rx: number;
  ry: number;
  rz: number;
  thickness?: number;
  uSegs?: number;
  vSegs?: number;
  thetaMaxFn: (phi: number) => number;
  partPhi?: number | null;
  partDepth?: number;
}): THREE.BufferGeometry {
  const rx = opts.rx;
  const ry = opts.ry;
  const rz = opts.rz;
  const th = opts.thickness ?? 0.022;
  const uSegs = opts.uSegs ?? 40;
  const vSegs = opts.vSegs ?? 16;
  const partPhi = opts.partPhi ?? null;
  const partDepth = opts.partDepth ?? 0.032;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = crown top -> 1 = hairline edge
    // Gently tuck edge down onto skull at v -> 1 so hairline looks flush & natural
    const rimTaper = v > 0.85 ? 1 - ((v - 0.85) / 0.15) * 0.72 : 1;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const phi = u * Math.PI * 2; // 0 = front (+Z), PI/2 = right (+X), PI = back (-Z), 3PI/2 = left (-X)
      const tMax = opts.thetaMaxFn(phi);
      const theta = 0.015 + v * Math.max(0.08, tMax - 0.015);

      // Subtle sculpted crown part groove for center-part / side-part styles
      let partDip = 0;
      if (partPhi !== null && Math.cos(phi - partPhi) > 0.85 && v < 0.95) {
        const dAng = Math.abs(Math.atan2(Math.sin(phi - partPhi), Math.cos(phi - partPhi)));
        if (dAng < 0.14) {
          partDip = partDepth * (1 - dAng / 0.14) * Math.sin(v * Math.PI * 0.85);
        }
      }

      const rOff = th * rimTaper - partDip;
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      positions.push(
        (rx + rOff) * st * Math.sin(phi),
        (ry + rOff) * ct,
        (rz + rOff) * st * Math.cos(phi)
      );
      uvs.push(u * 2.5, v);
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + iu + 1;
      const d = iv * stride + iu + 1;
      // Outward CCW for phi measured from +Z toward +X (sin phi, cos phi)
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a SEAMLESS, fluted, double-sided plush back-of-head & side-draping hair curtain shell!
 * Supports exact per-style waist pinch, shoulder flare, twin-V wolf tail, and silky vertical hair-lock relief.
 */
function buildHairCurtainShellGeometry(opts: {
  rx: number;
  ry: number;
  rz: number;
  bottomY: number;
  startTheta?: number;
  phiHalfSpan?: number;
  flare?: number;
  waveAmt?: number;
  fluteAmp?: number;
  fluteFreq?: number;
  thickness?: number;
  uSegs?: number;
  vSegs?: number;
  flareFn?: (v: number) => number;
  hemDropFn?: (absF: number) => number;
  wrapZForward?: number; // extends side edges subtly forward around cheeks for girl long hair!
}): THREE.BufferGeometry {
  const rx = opts.rx;
  const ry = opts.ry;
  const rz = opts.rz;
  const bottomY = opts.bottomY;
  const startTheta = opts.startTheta ?? 0.5;
  const phiHalfSpan = opts.phiHalfSpan ?? 1.5;
  const flare = opts.flare ?? 0.06;
  const waveAmt = opts.waveAmt ?? 0;
  const fluteAmp = opts.fluteAmp ?? 0.011;
  const fluteFreq = opts.fluteFreq ?? 11;
  const thickness = opts.thickness ?? 0.056;
  const uSegs = opts.uSegs ?? 32;
  const vSegs = opts.vSegs ?? 18;
  const wrapZForward = opts.wrapZForward ?? 0;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let pass = 0; pass < 2; pass++) {
    const isOuter = pass === 0;
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const yTop = ry * Math.cos(startTheta) + 0.015;
      const y = yTop + (bottomY - yTop) * v;

      const skullEnv = Math.sin(startTheta + (Math.PI * 0.5 - startTheta) * Math.min(1, v * 1.55));
      const baseScale = Math.max(0.84, skullEnv);
      const flareOffset = opts.flareFn
        ? opts.flareFn(v)
        : v > 0.3
          ? flare * Math.pow(Math.max(0, (v - 0.3) / 0.7), 1.15)
          : 0;
      const waveOffset = waveAmt * Math.sin(v * Math.PI * 2.4);
      const edgeTaper = v > 0.88 ? 1 - ((v - 0.88) / 0.12) * 0.55 : 1;

      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs;
        const f = u * 2 - 1; // -1..1
        const absF = Math.abs(f);
        const phi = Math.PI + f * phiHalfSpan;

        const hemLift = opts.hemDropFn
          ? opts.hemDropFn(absF) * v
          : Math.pow(absF, 2.1) * (bottomY < -0.25 ? 0.08 : 0.03) * v;
        // Subtle vertical sculpted hair-lock relief so dark hair catches light gracefully!
        const flute = isOuter ? fluteAmp * Math.sin(f * fluteFreq * Math.PI) * (0.35 + 0.65 * v) : 0;
        const rOff =
          (isOuter ? thickness * edgeTaper : 0.008) +
          flareOffset +
          waveOffset * Math.cos(f * 3.0) +
          flute;

        const radX = (rx * baseScale + rOff) * (1 + absF * 0.02);
        const radZ = rz * baseScale + rOff;
        // Gently bring front-most side edges forward past the jaw for lush girl face framing
        const forwardPull = wrapZForward * Math.pow(absF, 2.4) * Math.min(1, v * 1.6);

        positions.push(
          radX * Math.sin(phi),
          y + hemLift,
          radZ * Math.cos(phi) - 0.012 + forwardPull
        );
        uvs.push(u * 2.2, v);
      }
    }
  }

  const stride = uSegs + 1;
  const layerOffset = (vSegs + 1) * stride;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + iu + 1;
      const d = iv * stride + iu + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
      const ia = layerOffset + a;
      const ib = layerOffset + b;
      const ic = layerOffset + c;
      const id = layerOffset + d;
      indices.push(ia, id, ib);
      indices.push(ib, id, ic);
    }
  }
  const botRow = vSegs * stride;
  for (let iu = 0; iu < uSegs; iu++) {
    const o1 = botRow + iu;
    const o2 = botRow + iu + 1;
    const i1 = layerOffset + botRow + iu;
    const i2 = layerOffset + botRow + iu + 1;
    indices.push(o1, i1, o2);
    indices.push(o2, i1, i2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface AvatarRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  phaseOffset: number;
  avatarCode: string;
  lastLabelKey: string;
  setLabel: (name: string, statusText: string | null, statusColor: string, isSelf: boolean) => void;
  setOpacity: (alpha: number) => void;
  setPose: (mode: 'idle' | 'dance' | 'sit' | 'eliminated', elapsed: number) => void;
  dispose: () => void;
}

export function buildAvatar3D(
  config: AvatarConfig,
  phaseOffset: number,
  avatarCode: string,
  showFloorRing = true
): AvatarRig {
  const skin = AVATAR_SKINS[config.skin] ?? AVATAR_SKINS[2];
  const hairCol = AVATAR_HAIR_COLORS[config.hairColor] ?? AVATAR_HAIR_COLORS[0];
  const topCol = AVATAR_OUTFIT_COLORS[config.topColor] ?? AVATAR_OUTFIT_COLORS[1];
  const bottomCol = AVATAR_BOTTOM_COLORS[config.bottomColor] ?? AVATAR_BOTTOM_COLORS[0];
  const shoeCol = AVATAR_SHOE_COLORS[config.shoeColor] ?? AVATAR_SHOE_COLORS[0];
  const isGirl = config.gender === 'f';

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const hairTex = getHairTexture(hairCol.hex);
  const hairBaseTex = getHairBaseTexture(hairCol.hex);
  const fadeLowTex = getFadeScalpTexture(hairCol.hex, skin.hex, 'low');
  const fadeMidTex = getFadeScalpTexture(hairCol.hex, skin.hex, 'mid');
  const topTex = getPatternTexture(config.pattern, topCol.hex);

  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.hex),
    roughness: 0.72,
    metalness: 0.0,
  });
  const hairColObj = new THREE.Color(hairCol.hex);
  const hairIsDark = hexLuminance(hairCol.hex) < 0.14;
  const hairMat = new THREE.MeshStandardMaterial({
    map: hairTex,
    emissive: hairIsDark ? new THREE.Color('#2d3345') : hairColObj.clone().multiplyScalar(0.05),
    emissiveIntensity: hairIsDark ? 0.34 : 0.14,
    roughness: 0.4,
    metalness: 0.06,
    side: THREE.FrontSide,
  });
  const hairBaseMat = new THREE.MeshStandardMaterial({
    map: hairBaseTex,
    emissive: hairIsDark ? new THREE.Color('#282e3f') : hairColObj.clone().multiplyScalar(0.04),
    emissiveIntensity: hairIsDark ? 0.3 : 0.12,
    roughness: 0.48,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const fadeLowMat = new THREE.MeshStandardMaterial({
    map: fadeLowTex,
    roughness: 0.62,
    metalness: 0.0,
  });
  const fadeMidMat = new THREE.MeshStandardMaterial({
    map: fadeMidTex,
    roughness: 0.62,
    metalness: 0.0,
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: topTex,
    roughness: 0.56,
    metalness: 0.03,
  });
  const topSolidMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(topCol.hex),
    roughness: 0.56,
    metalness: 0.03,
  });
  const bottomMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bottomCol.hex),
    roughness: 0.64,
    metalness: 0.02,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.54,
    metalness: 0.02,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1b2130,
    roughness: 0.48,
    metalness: 0.1,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shoeCol.hex),
    roughness: 0.38,
    metalness: 0.06,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: config.shoes === 4 ? 0x1c1c24 : 0xf8fafc,
    roughness: 0.58,
    metalness: 0.0,
  });

  // Glowing floor identity ring underneath avatar
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(topCol.hex),
    transparent: true,
    opacity: showFloorRing ? 0.78 : 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.4, 24), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.03;
  ringMesh.visible = showFloorRing;
  group.add(ringMesh);

  // ---------------- BOTTOMS & SHOES (14 Bottoms + 10 Shoe Models!) ----------------
  const isShortBottom = config.bottom >= 7 && config.bottom <= 9; // shorts
  const isSkirt = config.bottom >= 10; // skirts (10 mini, 11 plisket, 12 long, 13 denim)
  const isLongSkirt = config.bottom === 12;
  const isBareLeg = isShortBottom || (isSkirt && !isLongSkirt);

  const makeLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.56, 0);

    const legRadius = config.bottom === 6 ? 0.1 : 0.082; // Baggy wider!
    if (isBareLeg) {
      // Exposed lower leg skin + shorts hem if shorts
      const skinLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.25, 6, 12), skinMat);
      skinLeg.position.y = -0.2;
      pivot.add(skinLeg);

      if (isShortBottom) {
        const shortH = config.bottom === 8 ? 0.18 : 0.22;
        const shortCuff = new THREE.Mesh(
          new THREE.CylinderGeometry(0.092, 0.096, shortH, 12),
          bottomMat
        );
        shortCuff.position.y = -0.09;
        pivot.add(shortCuff);
        if (config.bottom === 8) {
          // Sporty white hem stripe
          const trim = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.012, 6, 14), whiteMat);
          trim.rotation.x = Math.PI / 2;
          trim.position.y = -0.175;
          pivot.add(trim);
        }
      } else {
        // Cute white ankle socks for skirts
        const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.074, 0.13, 12), whiteMat);
        sock.position.y = -0.37;
        pivot.add(sock);
      }
    } else {
      // Long pants variants (0..6 & hidden legs under long skirt)
      const pantLeg = new THREE.Mesh(
        new THREE.CapsuleGeometry(legRadius, 0.26, 6, 12),
        bottomMat
      );
      pantLeg.position.y = -0.2;
      pivot.add(pantLeg);

      if (config.bottom === 2) {
        // Cargo pocket on outer thigh!
        const pkt = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.11, 0.1, 2, 0.015), bottomMat);
        pkt.position.set(xOffset < 0 ? -legRadius - 0.01 : legRadius + 0.01, -0.18, 0);
        pivot.add(pkt);
      } else if (config.bottom === 3) {
        // Jogger ribbed ankle cuff
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.07, 12), bottomMat);
        cuff.position.y = -0.38;
        pivot.add(cuff);
      } else if (config.bottom === 5) {
        // Track pants white side stripe
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.34, 0.032), whiteMat);
        stripe.position.set(xOffset < 0 ? -legRadius - 0.002 : legRadius + 0.002, -0.2, 0);
        pivot.add(stripe);
      } else if (config.bottom === 1) {
        // Jeans folded light cuff
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.045, 12), whiteMat);
        cuff.position.y = -0.38;
        pivot.add(cuff);
      }
    }

    // 10 Distinct Shoe Silhouettes!
    if (config.shoes === 7) {
      // Sandal Slide (bare toes + thick strap)
      const foot = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.08, 0.25, 3, 0.03), skinMat);
      foot.position.set(0, -0.49, 0.05);
      const strap = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.06, 0.1, 2, 0.02), shoeMat);
      strap.position.set(0, -0.455, 0.08);
      const sole = new THREE.Mesh(new RoundedBoxGeometry(0.185, 0.04, 0.28, 2, 0.015), soleMat);
      sole.position.set(0, -0.535, 0.05);
      pivot.add(foot, strap, sole);
    } else {
      const isHigh = config.shoes === 1 || config.shoes === 4 || config.shoes === 9;
      const isPlatform = config.shoes === 6;
      const isChunky = config.shoes === 2 || config.shoes === 4 || config.shoes === 8;
      const shoeH = isHigh ? 0.18 : 0.12;
      const shoeW = isChunky ? 0.198 : 0.182;
      const shoeLen = config.shoes === 2 ? 0.305 : 0.28;
      const soleH = isPlatform ? 0.082 : 0.045;

      const upper = new THREE.Mesh(
        new RoundedBoxGeometry(shoeW, shoeH, shoeLen, 3, 0.045),
        shoeMat
      );
      upper.position.set(0, -0.47 + (isHigh ? 0.03 : 0) + (isPlatform ? 0.02 : 0), 0.05);
      pivot.add(upper);

      const sole = new THREE.Mesh(
        new RoundedBoxGeometry(shoeW + 0.012, soleH, shoeLen + 0.015, 2, 0.018),
        soleMat
      );
      sole.position.set(0, -0.535 + (isPlatform ? 0.016 : 0), 0.05);
      pivot.add(sole);

      if (config.shoes === 9 || config.shoes === 1) {
        // High-Top / Basket Pro ankle collar accent
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.04, 12), whiteMat);
        collar.position.set(0, -0.37, 0.01);
        pivot.add(collar);
      } else if (config.shoes === 3) {
        // Loafers gold penny bar
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.02, 0.04),
          new THREE.MeshStandardMaterial({ color: 0xffd600, metalness: 0.7, roughness: 0.3 })
        );
        bar.position.set(0, -0.405, 0.08);
        pivot.add(bar);
      } else if (config.shoes === 0 || config.shoes === 2) {
        // Crisp sneaker side stripe
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(shoeW + 0.008, 0.028, 0.14), whiteMat);
        stripe.position.set(0, -0.47, 0.04);
        pivot.add(stripe);
      }
    }
    return pivot;
  };
  const leftLeg = makeLeg(isGirl ? -0.112 : -0.122);
  const rightLeg = makeLeg(isGirl ? 0.112 : 0.122);
  bodyGroup.add(leftLeg, rightLeg);

  // Waistband / Skirts rendered cleanly around hips
  const waistY = 0.56;
  if (isSkirt) {
    if (config.bottom === 11) {
      // Crisp radial Pleated Skirt (Rok Plisket)
      const baseSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.35, 0.28, 16), bottomMat);
      baseSkirt.position.set(0, waistY - 0.03, 0);
      bodyGroup.add(baseSkirt);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.04), bottomMat);
        pleat.position.set(Math.sin(a) * 0.27, waistY - 0.035, Math.cos(a) * 0.27);
        pleat.rotation.y = a;
        pleat.rotation.x = -0.42;
        bodyGroup.add(pleat);
      }
    } else if (config.bottom === 12) {
      // Long Flowing Skirt (Rok Panjang)
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.34, 0.48, 20), bottomMat);
      skirt.position.set(0, waistY - 0.14, 0);
      bodyGroup.add(skirt);
    } else {
      // Mini (10) or Denim Skirt (13)
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, config.bottom === 13 ? 0.28 : 0.33, 0.24, 18),
        bottomMat
      );
      skirt.position.set(0, waistY - 0.01, 0);
      bodyGroup.add(skirt);
      if (config.bottom === 13) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.04), whiteMat);
        seam.position.set(0, waistY - 0.01, 0.23);
        bodyGroup.add(seam);
      }
    }
  } else {
    // Clean waist belt band bridging pants & torso seamlessly
    const waist = new THREE.Mesh(
      new RoundedBoxGeometry(isGirl ? 0.36 : 0.42, 0.1, isGirl ? 0.25 : 0.28, 2, 0.04),
      bottomMat
    );
    waist.position.set(0, waistY + 0.02, 0);
    bodyGroup.add(waist);
  }

  // ---------------- PLUSH ROUNDED TORSO & 12 TOPS (0..11) ----------------
  const torsoW = isGirl ? 0.36 : 0.43;
  const torsoD = isGirl ? 0.25 : 0.28;
  const isOpenFront = config.top === 3 || config.top === 4 || config.top === 8 || config.top === 10;

  const torso = new THREE.Mesh(
    new RoundedBoxGeometry(torsoW, 0.46, torsoD, 3, 0.08),
    config.top === 11 ? whiteMat : topMat
  );
  torso.position.y = 0.81;
  bodyGroup.add(torso);

  // Cute short neck connecting torso to head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.09, 0.14, 12), skinMat);
  neck.position.set(0, 1.07, 0);
  bodyGroup.add(neck);

  // Top-specific crisp 3D details
  if (config.top === 2 || config.top === 4) {
    // Hoodie Street (2) & Jaket Hoodie Zip (4)
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.056, 10, 18), topSolidMat);
    hood.rotation.x = Math.PI / 2 - 0.18;
    hood.position.set(0, 1.03, -0.04);
    bodyGroup.add(hood);
    if (config.top === 2) {
      const pocket = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.13, 0.045, 2, 0.02), topSolidMat);
      pocket.position.set(0, 0.68, torsoD / 2 + 0.01);
      bodyGroup.add(pocket);
      for (const x of [-0.056, 0.056]) {
        const cord = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.12, 4, 6), whiteMat);
        cord.position.set(x, 0.9, torsoD / 2 + 0.018);
        bodyGroup.add(cord);
      }
    } else {
      // Zipper line
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.43, 0.028), whiteMat);
      zip.position.set(0, 0.81, torsoD / 2 + 0.014);
      bodyGroup.add(zip);
    }
  } else if (config.top === 3) {
    // Jaket Varsity (white hem + white snap button stripe!)
    const trim = new THREE.Mesh(new RoundedBoxGeometry(torsoW + 0.02, 0.06, torsoD + 0.02, 2, 0.02), whiteMat);
    trim.position.set(0, 0.6, 0);
    const stripe = new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.4, 0.03, 2, 0.01), whiteMat);
    stripe.position.set(0, 0.81, torsoD / 2 + 0.012);
    bodyGroup.add(trim, stripe);
  } else if (config.top === 5) {
    // Jaket Bomber (ribbed dark collar + hem + shiny zip!)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.034, 8, 16), darkMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.03, 0);
    const hem = new THREE.Mesh(new RoundedBoxGeometry(torsoW + 0.018, 0.058, torsoD + 0.018, 2, 0.02), darkMat);
    hem.position.set(0, 0.6, 0);
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.42, 0.026), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 }));
    zip.position.set(0, 0.81, torsoD / 2 + 0.014);
    bodyGroup.add(collar, hem, zip);
  } else if (config.top === 6) {
    // Kemeja Flanel (collar flaps + front buttons)
    const collarL = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.045, 0.04, 2, 0.01), topSolidMat);
    collarL.position.set(-0.075, 1.02, torsoD / 2 + 0.01);
    collarL.rotation.z = -0.3;
    const collarR = collarL.clone();
    collarR.position.x = 0.075;
    collarR.rotation.z = 0.3;
    bodyGroup.add(collarL, collarR);
    for (const by of [0.92, 0.81, 0.7]) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), whiteMat);
      btn.position.set(0, by, torsoD / 2 + 0.015);
      bodyGroup.add(btn);
    }
  } else if (config.top === 7) {
    // Sweater Rajut (cozy turtleneck ribbing!)
    const turtle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.08, 14), topSolidMat);
    turtle.position.set(0, 1.045, 0);
    const hem = new THREE.Mesh(new RoundedBoxGeometry(torsoW + 0.015, 0.06, torsoD + 0.015, 2, 0.02), topSolidMat);
    hem.position.set(0, 0.6, 0);
    bodyGroup.add(turtle, hem);
  } else if (config.top === 8) {
    // Blazer Keren (white inner shirt + red tie!)
    const shirt = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.36, 0.035, 2, 0.01), whiteMat);
    shirt.position.set(0, 0.85, torsoD / 2 + 0.012);
    const tie = new THREE.Mesh(
      new RoundedBoxGeometry(0.052, 0.25, 0.038, 2, 0.01),
      new THREE.MeshStandardMaterial({ color: 0xe60012, roughness: 0.45 })
    );
    tie.position.set(0, 0.82, torsoD / 2 + 0.024);
    bodyGroup.add(shirt, tie);
  } else if (config.top === 9) {
    // Jersey Sport (clean bold chest band!)
    const band = new THREE.Mesh(new RoundedBoxGeometry(torsoW + 0.016, 0.09, torsoD + 0.016, 2, 0.02), whiteMat);
    band.position.set(0, 0.82, 0);
    bodyGroup.add(band);
  } else if (config.top === 10) {
    // Cardigan Lucu (open front showing cute white tee!)
    const innerTee = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.42, 0.032, 2, 0.01), whiteMat);
    innerTee.position.set(0, 0.81, torsoD / 2 + 0.012);
    bodyGroup.add(innerTee);
  } else if (config.top === 11) {
    // Blouse Pita (sweet colored waist ribbon bow!)
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), topSolidMat);
    knot.position.set(0, 0.94, torsoD / 2 + 0.024);
    const bowL = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.05, 0.03, 2, 0.015), topSolidMat);
    bowL.position.set(-0.055, 0.94, torsoD / 2 + 0.02);
    bowL.rotation.z = 0.2;
    const bowR = bowL.clone();
    bowR.position.x = 0.055;
    bowR.rotation.z = -0.2;
    bodyGroup.add(knot, bowL, bowR);
  }

  // Subtle ribbed cuff for open front jackets if unused
  if (isOpenFront && config.top === 4) {
    const hem = new THREE.Mesh(new RoundedBoxGeometry(torsoW + 0.016, 0.05, torsoD + 0.016, 2, 0.02), topSolidMat);
    hem.position.set(0, 0.6, 0);
    bodyGroup.add(hem);
  }

  // ---------------- ARMS (Short sleeve vs Long sleeve!) ----------------
  const isShortSleeve = config.top === 0 || config.top === 9 || config.top === 11;
  const sleeveMat = config.top === 3 ? whiteMat : config.top === 11 ? topSolidMat : topMat;

  const makeArm = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.98, 0);

    if (isShortSleeve) {
      // Crisp short sleeve + bare skin forearm!
      const capSleeve = new THREE.Mesh(
        new THREE.CapsuleGeometry(config.top === 11 ? 0.088 : 0.078, 0.07, 6, 12),
        sleeveMat
      );
      capSleeve.position.y = -0.07;
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.14, 6, 10), skinMat);
      forearm.position.y = -0.2;
      pivot.add(capSleeve, forearm);
    } else {
      // Full plush long sleeve
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.2, 6, 12), sleeveMat);
      sleeve.position.y = -0.14;
      pivot.add(sleeve);
    }

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), skinMat);
    hand.position.y = -0.31;
    pivot.add(hand);
    return pivot;
  };
  const leftArm = makeArm(isGirl ? -0.255 : -0.305);
  const rightArm = makeArm(isGirl ? 0.255 : 0.305);
  bodyGroup.add(leftArm, rightArm);

  // ---------------- SCULPTED SEAMLESS HEAD (y = 1.4) ----------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.4, 0);
  bodyGroup.add(headGroup);

  const headRadius = 0.36;
  const rx = headRadius * 1.05; // 0.378 (left-right)
  const ry = headRadius; // 0.360 (up-down)
  const rz = headRadius * 0.96; // 0.346 (front-back)

  const faceTex = getFaceTexture(config.face, skin.hex, skin.blushHex, hairCol.hex, isGirl);
  const headFaceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.72,
    metalness: 0.0,
  });

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 32, 24), headFaceMat);
  headMesh.rotation.y = -Math.PI / 2;
  headMesh.scale.set(0.96, 1.0, 1.05);
  headGroup.add(headMesh);

  // Cute 3D ears
  const earGeo = new THREE.SphereGeometry(0.072, 10, 10);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-rx * 0.96, -0.02, -0.01);
  earL.scale.set(0.56, 0.95, 0.72);
  const earR = earL.clone();
  earR.position.x = rx * 0.96;
  headGroup.add(earL, earR);

  // Cute tiny sculpted 3D button nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 10), skinMat);
  nose.position.set(0, -0.045, rz * 0.99);
  nose.scale.set(1.15, 0.85, 0.78);
  headGroup.add(nose);

  // ---------------- 20 REFERENCE-ACCURATE 3D SCULPTED HAIRSTYLES (10 COWO + 10 CEWE) ----------------
  const skullPt = (theta: number, phi: number, extra = 0.028): THREE.Vector3 =>
    new THREE.Vector3(
      (rx + extra) * Math.sin(theta) * Math.sin(phi),
      (ry + extra) * Math.cos(theta),
      (rz + extra) * Math.sin(theta) * Math.cos(phi)
    );

  const addRibbon = (
    pts: THREE.Vector3[],
    wStart: number,
    wEnd: number,
    tStart = 0.028,
    tEnd = 0.008,
    outDirHint?: THREE.Vector3,
    rootTaper = 0.58,
    mat: THREE.Material = hairMat
  ) => {
    const geo = buildHairRibbonGeometry(pts, wStart, wEnd, tStart, tEnd, 14, 10, outDirHint, rootTaper);
    const mesh = new THREE.Mesh(geo, mat);
    headGroup.add(mesh);
    return mesh;
  };

  /**
   * Anatomical scalp hair cap whose front hairline stays HIGH above the forehead/eyebrows
   * (theta ~0.24π..0.30π in front, ~0.46π at temples, ~0.78π at nape) — zero black bowl covering the face!
   */
  const addScalpBase = (
    opts: {
      fade?: 'none' | 'low' | 'mid' | 'high';
      frontTheta?: number;
      templeTheta?: number;
      backTheta?: number;
      extraR?: number;
      partPhi?: number | null;
      partNotch?: number;
    } = {}
  ) => {
    const frontT = opts.frontTheta ?? Math.PI * 0.27;
    const templeT = opts.templeTheta ?? Math.PI * 0.44;
    const backT = opts.backTheta ?? Math.PI * 0.72;
    const exR = opts.extraR ?? 0.008;

    const capGeo = buildHairCapGeometry({
      rx: rx + exR,
      ry: ry + exR,
      rz: rz + exR,
      thickness: 0.028,
      partPhi: opts.partPhi ?? null,
      partDepth: opts.partPhi !== null && opts.partPhi !== undefined ? 0.026 : 0,
      thetaMaxFn: (phi) => {
        const c = Math.cos(phi); // +1 front, 0 sides, -1 back
        const absS = Math.abs(Math.sin(phi));
        let baseT: number;
        if (c >= 0) {
          // Smooth forehead -> temple hairline curve
          const w = Math.pow(absS, 1.8);
          baseT = frontT + (templeT - frontT) * w;
        } else {
          // Smooth temple -> back-of-head nape curve
          const w = Math.pow(-c, 1.15);
          baseT = templeT + (backT - templeT) * w;
        }
        // Subtle crisp V-notch right at hair part (for girl center/side part & boy curtains)
        if (opts.partPhi !== null && opts.partPhi !== undefined && opts.partNotch) {
          const dAng = Math.abs(Math.atan2(Math.sin(phi - opts.partPhi), Math.cos(phi - opts.partPhi)));
          if (dAng < 0.26) {
            baseT -= opts.partNotch * Math.pow(Math.max(0, 1 - dAng / 0.26), 1.5);
          }
        }
        return baseT;
      },
    });
    headGroup.add(new THREE.Mesh(capGeo, hairBaseMat));

    // Optional clean barbershop fade layer strictly on lower sides & back (NEVER on front forehead!)
    if (opts.fade === 'low' || opts.fade === 'mid' || opts.fade === 'high') {
      const startT = opts.fade === 'high' ? 0.3 : opts.fade === 'mid' ? 0.36 : 0.44;
      const backGeo = new THREE.SphereGeometry(
        headRadius + 0.012,
        28,
        16,
        Math.PI * 0.06,
        Math.PI * 0.88,
        Math.PI * startT,
        Math.PI * (0.82 - startT)
      );
      backGeo.scale(1.045, 1.0, 0.965);
      const back = new THREE.Mesh(backGeo, opts.fade === 'low' ? fadeLowMat : fadeMidMat);
      back.rotation.y = Math.PI;
      back.position.set(0, 0.0, -0.008);
      headGroup.add(back);
    }
  };

  // Seamless gapless fluted back hair shell
  const addBackShell = (opts: {
    bottomY: number;
    flare?: number;
    waveAmt?: number;
    fluteAmp?: number;
    fluteFreq?: number;
    thickness?: number;
    phiHalfSpan?: number;
    startTheta?: number;
    wrapZForward?: number;
    flareFn?: (v: number) => number;
    hemDropFn?: (absF: number) => number;
  }) => {
    const geo = buildHairCurtainShellGeometry({
      rx: rx + 0.018,
      ry: ry + 0.018,
      rz: rz + 0.018,
      bottomY: opts.bottomY,
      startTheta: opts.startTheta ?? 0.48,
      phiHalfSpan: opts.phiHalfSpan ?? 1.5,
      flare: opts.flare ?? 0.05,
      waveAmt: opts.waveAmt ?? 0,
      fluteAmp: opts.fluteAmp ?? 0.011,
      fluteFreq: opts.fluteFreq ?? 11,
      thickness: opts.thickness ?? 0.056,
      wrapZForward: opts.wrapZForward ?? 0,
      flareFn: opts.flareFn,
      hemDropFn: opts.hemDropFn,
    });
    const mesh = new THREE.Mesh(geo, hairBaseMat);
    headGroup.add(mesh);
    return mesh;
  };

  // Layered back strand detail locks hugging the back curtain cleanly
  const addBackDetailLocks = (
    bottomY: number,
    flare: number,
    count: number,
    width: number,
    waveAmt = 0,
    curlInTip = false
  ) => {
    for (let i = 0; i < count; i++) {
      const f = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const phi = Math.PI + f * 1.18;
      const ox = Math.sin(phi);
      const oz = Math.cos(phi);
      const wOff = waveAmt * Math.sin(i * 1.9);
      const tipR = curlInTip ? flare * 0.4 : flare * 1.16;
      addRibbon(
        [
          skullPt(0.45, phi, 0.042),
          skullPt(1.22, phi, 0.068),
          new THREE.Vector3(
            (rx + flare + 0.025 + wOff) * ox,
            bottomY + Math.max(0.18, Math.abs(bottomY) * 0.42),
            (rz + flare + 0.018) * oz - 0.015
          ),
          new THREE.Vector3(
            (rx + tipR + 0.01 - wOff * 0.4) * ox,
            bottomY + Math.abs(f) * (bottomY < -0.5 ? 0.07 : 0.03),
            (rz + tipR) * oz - 0.02
          ),
        ],
        width,
        0.016,
        0.024,
        0.007,
        new THREE.Vector3(ox, 0.08, oz)
      );
    }
  };

  /**
   * Girl Signature: Smooth continuous sleek side drapes framing BOTH cheeks tightly
   * (exact tall oval face cutout from the screenshot, flowing in front of shoulders down to chest!).
   */
  const addGirlFrontSideDrape = (opts: {
    bottomY: number;
    partX?: number;
    cheekPinch?: boolean;
    curlIn?: boolean;
    flare?: number;
    width?: number;
    zFront?: number;
    crownPuff?: number;
  }) => {
    const fl = opts.flare ?? 0.038;
    const w = opts.width ?? 0.095;
    const zF = opts.zFront ?? 0.145;
    const pX = opts.partX ?? 0;
    const puff = opts.crownPuff ?? 0.02;

    for (const side of [-1, 1] as const) {
      const startX = pX + side * (0.045 + Math.max(0, -side * pX * 0.25));
      // Smooth inner cheek-hugging curtain panel (defines the exact clean oval face cutout!)
      addRibbon(
        [
          new THREE.Vector3(startX, 0.34, 0.16),
          new THREE.Vector3(side * (rx - 0.018 + puff * 0.4), 0.22 + puff, zF + 0.1),
          new THREE.Vector3(
            side * (rx + (opts.cheekPinch ? -0.02 : 0.006)),
            -0.06,
            zF + 0.04
          ),
          new THREE.Vector3(
            side * (rx + (opts.cheekPinch ? 0.008 : fl * 0.5)),
            opts.bottomY * 0.56,
            zF + 0.0
          ),
          new THREE.Vector3(
            side * (rx + (opts.curlIn ? -0.038 : fl * 0.85)),
            opts.bottomY,
            opts.curlIn ? zF + 0.045 : zF - 0.01
          ),
        ],
        w,
        0.044,
        0.034,
        0.014,
        new THREE.Vector3(side * 0.6, 0.05, 0.8),
        0.48
      );
      // Mid-cheek silky bridge connecting inner curtain seamlessly back around ears to back shell
      addRibbon(
        [
          new THREE.Vector3(side * 0.22, 0.31 + puff * 0.5, 0.06),
          new THREE.Vector3(side * (rx + 0.028 + puff * 0.3), 0.08, 0.04),
          new THREE.Vector3(side * (rx + (opts.cheekPinch ? 0.015 : fl * 0.7)), -0.26, -0.02),
          new THREE.Vector3(
            side * (rx + (opts.curlIn ? -0.01 : fl * 1.0)),
            opts.bottomY + 0.02,
            -0.04
          ),
        ],
        w * 1.04,
        0.042,
        0.036,
        0.014,
        new THREE.Vector3(side * 0.92, 0.05, 0.25),
        0.65
      );
    }
  };

  /**
   * Girl/Boy Signature: Clean lifted center/side-parted smooth crown arches
   * that leave a crisp visible hairline part WITHOUT colliding fat blobs at x=0!
   */
  const addPartedCrown = (partX = 0, puffY = 0.032, cheekFlare = 0.0) => {
    for (const side of [-1, 1] as const) {
      const rootX = partX + side * 0.038;
      // Front crown sweep framing top corners of forehead
      addRibbon(
        [
          new THREE.Vector3(rootX, 0.352, 0.145),
          new THREE.Vector3(rootX + side * 0.145, 0.365 + puffY, 0.215),
          new THREE.Vector3(side * (rx + 0.018 + cheekFlare), 0.18, 0.21),
          new THREE.Vector3(side * (rx + 0.022 + cheekFlare), 0.04, 0.15),
        ],
        0.084,
        0.042,
        0.03,
        0.014,
        new THREE.Vector3(side * 0.42, 0.65, 0.62),
        0.44
      );
      // Mid-top rounded dome fullness behind the part
      addRibbon(
        [
          new THREE.Vector3(rootX, 0.372, -0.02),
          new THREE.Vector3(rootX + side * 0.175, 0.382 + puffY, -0.02),
          new THREE.Vector3(side * (rx + 0.03 + cheekFlare), 0.16, -0.02),
        ],
        0.105,
        0.06,
        0.032,
        0.018,
        new THREE.Vector3(side * 0.62, 0.72, -0.05),
        0.52
      );
    }
  };

  const addSideLock = (
    side: -1 | 1,
    pts: THREE.Vector3[],
    wStart: number,
    wEnd: number,
    tStart = 0.026
  ) => {
    addRibbon(pts, wStart, wEnd, tStart, 0.008, new THREE.Vector3(side * 0.85, 0.08, 0.48), 0.55);
  };

  // =========================================================================
  // ===================== 10 BOY HAIRSTYLES (0..9) ==========================
  // =========================================================================
  if (config.hair === 0) {
    // 1. MULLET (ref: clean shaved mid-fade temples exposing ears + swept-up messy top + long shaggy flared wavy back tail!)
    addScalpBase({
      fade: 'high',
      frontTheta: Math.PI * 0.24,
      templeTheta: Math.PI * 0.31,
      backTheta: Math.PI * 0.72,
    });
    // Swept-up & backward dynamic spiky textured top crown (forehead & ears stay clean & open!)
    const topStrands: Array<[number, number, number, number, number]> = [
      [0, 0.24, 0.47, -0.16, 0.074],
      [-0.085, 0.21, 0.45, -0.18, 0.068],
      [0.085, 0.21, 0.45, -0.18, 0.068],
      [-0.165, 0.14, 0.41, -0.2, 0.064],
      [0.165, 0.14, 0.41, -0.2, 0.064],
      [-0.04, 0.12, 0.49, -0.24, 0.064],
      [0.05, 0.12, 0.48, -0.24, 0.064],
    ];
    for (const [x, fz, hY, bz, w] of topStrands) {
      addRibbon(
        [
          new THREE.Vector3(x * 0.9, 0.265, fz),
          new THREE.Vector3(x * 0.98, hY, 0.04),
          new THREE.Vector3(x * 1.08, 0.34, bz),
          new THREE.Vector3(x * 1.14, 0.1, bz - 0.14),
        ],
        w,
        0.014,
        0.032,
        0.008,
        new THREE.Vector3(x * 0.4, 1, 0.15)
      );
    }
    // Iconic narrow shaggy wavy mullet tail flowing below shoulders with flared layered feathers
    addBackShell({
      bottomY: -0.62,
      phiHalfSpan: 0.86,
      thickness: 0.054,
      waveAmt: 0.028,
      fluteFreq: 9,
      fluteAmp: 0.014,
      flareFn: (v) =>
        v < 0.35
          ? 0.04 * Math.sin((v / 0.35) * Math.PI)
          : 0.11 * Math.pow(Math.max(0, (v - 0.35) / 0.65), 1.15),
      hemDropFn: (absF) => -0.07 * Math.pow(Math.max(0, absF), 1.6),
    });
    addBackDetailLocks(-0.24, 0.095, 7, 0.056, 0.024, false);
    addBackDetailLocks(-0.62, 0.125, 7, 0.056, 0.032, false);
  } else if (config.hair === 1) {
    // 2. TWO BLOCK (ref: clean low undercut + super smooth plush rounded mushroom back dome + choppy brow bangs!)
    addScalpBase({
      fade: 'low',
      frontTheta: Math.PI * 0.29,
      templeTheta: Math.PI * 0.42,
      backTheta: Math.PI * 0.66,
      extraR: 0.022,
    });
    addBackShell({
      bottomY: -0.02,
      flare: 0.034,
      phiHalfSpan: 1.42,
      thickness: 0.062,
      fluteFreq: 11,
      fluteAmp: 0.009,
      flareFn: (v) => 0.058 * Math.sin(Math.min(1, v) * Math.PI * 0.85),
    });
    // Soft rounded layered Korean choppy bangs brushing gently across upper forehead (ending cleanly ABOVE eyebrows!)
    const bangs: Array<[number, number, number, number]> = [
      [-0.64, -0.72, 1.16, 0.068],
      [-0.44, -0.52, 1.12, 0.072],
      [-0.24, -0.32, 1.09, 0.074],
      [-0.04, -0.14, 1.07, 0.074],
      [0.14, 0.04, 1.08, 0.074],
      [0.34, 0.24, 1.1, 0.072],
      [0.54, 0.46, 1.14, 0.07],
      [0.72, 0.66, 1.18, 0.066],
    ];
    for (const [p1, p2, endT, w] of bangs) {
      addRibbon(
        [
          skullPt(0.22, p1, 0.044),
          skullPt(0.68, (p1 + p2) * 0.5, 0.066),
          skullPt(endT, p2, 0.044),
        ],
        w,
        0.014,
        0.032,
        0.008,
        new THREE.Vector3(Math.sin(p2) * 0.5, 0.3, 1),
        0.65
      );
    }
    // Crisp soft tapered side block flaps right in front of ears
    for (const side of [-1, 1] as const) {
      addSideLock(
        side,
        [
          skullPt(0.42, side * 0.98, 0.042),
          skullPt(0.98, side * 1.12, 0.062),
          new THREE.Vector3(side * (rx + 0.038), -0.02, 0.1),
        ],
        0.088,
        0.024,
        0.034
      );
    }
    // Smooth plush back-dome contour locks above the clean low fade
    addBackDetailLocks(-0.02, 0.036, 7, 0.074, 0.006, true);
  } else if (config.hair === 2) {
    // 3. COMMA HAIR (ref: high soft center part + bold twin INWARD-curving C-hooks + full plush rounded wavy dome back!)
    addScalpBase({
      fade: 'low',
      frontTheta: Math.PI * 0.23,
      templeTheta: Math.PI * 0.42,
      backTheta: Math.PI * 0.68,
      extraR: 0.018,
      partPhi: 0,
      partNotch: 0.08,
    });
    addBackShell({
      bottomY: -0.14,
      flare: 0.034,
      phiHalfSpan: 1.42,
      thickness: 0.06,
      waveAmt: 0.014,
      fluteFreq: 12,
      flareFn: (v) => 0.052 * Math.sin(Math.min(1, v) * Math.PI * 0.88),
    });
    addBackDetailLocks(-0.14, 0.04, 7, 0.07, 0.014, true);
    addPartedCrown(0, 0.04, 0.01);
    for (const side of [-1, 1] as const) {
      // Bold iconic Comma C-curl hook sweeping OUT wide then curving sharply INWARD over forehead!
      addRibbon(
        [
          new THREE.Vector3(side * 0.035, 0.345, 0.18),
          new THREE.Vector3(side * 0.235, 0.295, 0.325),
          new THREE.Vector3(side * 0.295, 0.17, 0.345),
          new THREE.Vector3(side * 0.12, 0.105, 0.355), // C-hook curls cleanly inward above brow!
        ],
        0.086,
        0.02,
        0.036,
        0.01,
        new THREE.Vector3(side * 0.4, 0.25, 1),
        0.52
      );
      // Secondary lush outer cheek lock blending comma smoothly into sides
      addRibbon(
        [
          new THREE.Vector3(side * 0.12, 0.32, 0.12),
          new THREE.Vector3(side * 0.35, 0.21, 0.22),
          new THREE.Vector3(side * 0.37, 0.04, 0.19),
          new THREE.Vector3(side * 0.3, -0.04, 0.21),
        ],
        0.08,
        0.022,
        0.032,
        0.009,
        new THREE.Vector3(side * 0.78, 0.15, 0.62)
      );
    }
  } else if (config.hair === 3) {
    // 4. TAPER FADE (ref: sharp crisp square hairline + skin-to-hair gradient back taper fade + tall sleek pompadour!)
    addScalpBase({
      fade: 'mid',
      frontTheta: Math.PI * 0.23,
      templeTheta: Math.PI * 0.32,
      backTheta: Math.PI * 0.62,
    });
    for (let i = -3; i <= 3; i++) {
      const f = i / 3;
      const sx = f * 0.215;
      addRibbon(
        [
          new THREE.Vector3(sx * 0.88, 0.255, 0.255 - Math.abs(f) * 0.068),
          new THREE.Vector3(sx * 0.96, 0.495 - Math.abs(f) * 0.046, 0.14),
          new THREE.Vector3(sx * 1.02, 0.455 - Math.abs(f) * 0.038, -0.09),
          new THREE.Vector3(sx * 0.92, 0.22, -0.34),
        ],
        0.076,
        0.026,
        0.038,
        0.011,
        new THREE.Vector3(f * 0.32, 1, 0.2),
        0.72
      );
    }
    // Smooth tapered back crown blending cleanly into skin-to-hair gradient fade
    for (let i = -2; i <= 2; i++) {
      const phi = Math.PI + i * 0.32;
      addRibbon(
        [
          skullPt(0.32, phi, 0.038),
          skullPt(0.86, phi, 0.046),
          skullPt(1.38, phi, 0.024),
        ],
        0.074,
        0.018,
        0.028,
        0.008,
        new THREE.Vector3(Math.sin(phi), 0.2, Math.cos(phi))
      );
    }
  } else if (config.hair === 4) {
    // 5. FRENCH CROP (ref: clean mid fade + dense short spiky back crown tapering tightly to nape + blunt fringe!)
    addScalpBase({
      fade: 'mid',
      frontTheta: Math.PI * 0.27,
      templeTheta: Math.PI * 0.35,
      backTheta: Math.PI * 0.64,
    });
    // Forward-brushed textured top ending cleanly in a crisp blunt fringe ABOVE eyebrows!
    for (let i = -3; i <= 3; i++) {
      const f = i / 3;
      const sx = f * 0.22;
      addRibbon(
        [
          new THREE.Vector3(sx * 0.9, 0.33, -0.22),
          new THREE.Vector3(sx * 0.96, 0.42 - Math.abs(i) * 0.012, 0.03),
          new THREE.Vector3(sx, 0.25, 0.265 - Math.abs(f) * 0.045),
          new THREE.Vector3(sx * 1.01, 0.155, 0.295 - Math.abs(f) * 0.048),
        ],
        0.072,
        0.034,
        0.034,
        0.011,
        new THREE.Vector3(sx * 0.7, 0.85, 0.52),
        0.75
      );
    }
    // Crisp spiky micro-texture tufts across the crown & back crown
    const tufts: Array<[number, number, number]> = [
      [-0.14, 0.09, 0.44], [0.02, 0.13, 0.45], [0.15, 0.07, 0.43],
      [-0.08, -0.05, 0.455], [0.09, -0.06, 0.445], [0, -0.17, 0.42],
      [-0.14, -0.16, 0.4], [0.14, -0.16, 0.4],
    ];
    for (const [tx, tz, ty] of tufts) {
      addRibbon(
        [
          new THREE.Vector3(tx, 0.34, tz - 0.06),
          new THREE.Vector3(tx, ty, tz + 0.02),
          new THREE.Vector3(tx * 1.04, ty - 0.04, tz + 0.085),
        ],
        0.052,
        0.01,
        0.022,
        0.006,
        new THREE.Vector3(0, 1, 0.3)
      );
    }
    // Dense textured back crown locks tapering into tight nape fade
    for (let i = -3; i <= 3; i++) {
      const phi = Math.PI + i * 0.3;
      addRibbon(
        [
          skullPt(0.38, phi, 0.04),
          skullPt(0.92, phi, 0.046),
          skullPt(1.36, phi, 0.022),
        ],
        0.062,
        0.016,
        0.026,
        0.007,
        new THREE.Vector3(Math.sin(phi), 0.25, Math.cos(phi))
      );
    }
  } else if (config.hair === 5) {
    // 6. CURTAIN HAIR (ref: relaxed windswept center-parted waves + full rounded fluffy medium back w/ soft feather tips!)
    addScalpBase({
      fade: 'low',
      frontTheta: Math.PI * 0.23,
      templeTheta: Math.PI * 0.43,
      backTheta: Math.PI * 0.72,
      extraR: 0.016,
      partPhi: -0.06,
      partNotch: 0.09,
    });
    addBackShell({
      bottomY: -0.22,
      flare: 0.05,
      phiHalfSpan: 1.44,
      thickness: 0.058,
      waveAmt: 0.014,
      fluteFreq: 12,
      flareFn: (v) => 0.054 * Math.sin(Math.min(1, v) * Math.PI * 0.85),
    });
    addBackDetailLocks(-0.22, 0.056, 7, 0.066, 0.016, false);
    addPartedCrown(-0.02, 0.038, 0.016);
    for (const side of [-1, 1] as const) {
      // Relaxed outward-swept windswept wave curtain framing open triangular forehead
      addRibbon(
        [
          new THREE.Vector3(side * 0.03 - 0.015, 0.34, 0.18),
          new THREE.Vector3(side * 0.22, 0.28, 0.31),
          new THREE.Vector3(side * 0.37, 0.13, 0.23),
          new THREE.Vector3(side * 0.43, -0.04, 0.09),
        ],
        0.088,
        0.024,
        0.034,
        0.01,
        new THREE.Vector3(side * 0.65, 0.24, 0.72),
        0.5
      );
      addSideLock(
        side,
        [
          skullPt(0.4, side * 0.88, 0.046),
          skullPt(1.06, side * 1.1, 0.068),
          new THREE.Vector3(side * (rx + 0.072), -0.12, 0.06),
        ],
        0.09,
        0.024,
        0.034
      );
    }
  } else if (config.hair === 6) {
    // 7. LOW FADE (ref: crisp low rim fade strictly at bottom nape + dynamic wavy diagonal brushed-back top!)
    addScalpBase({
      fade: 'low',
      frontTheta: Math.PI * 0.24,
      templeTheta: Math.PI * 0.39,
      backTheta: Math.PI * 0.7,
    });
    for (let i = -3; i <= 3; i++) {
      const f = i / 3;
      const sx = f * 0.22;
      const waveX = (i % 2 === 0 ? 1 : -1) * 0.032;
      addRibbon(
        [
          new THREE.Vector3(sx + 0.01, 0.255, 0.24 - Math.abs(f) * 0.07),
          new THREE.Vector3(sx + waveX, 0.43 - Math.abs(f) * 0.038, 0.09),
          new THREE.Vector3(sx - waveX, 0.42 - Math.abs(f) * 0.038, -0.1),
          new THREE.Vector3(sx * 1.04, 0.22, -0.33),
        ],
        0.076,
        0.026,
        0.036,
        0.011,
        new THREE.Vector3(f * 0.28, 1, 0.22),
        0.65
      );
    }
    // Wavy back flow stopping cleanly above crisp low nape rim fade
    for (let i = -3; i <= 3; i++) {
      const phi = Math.PI + i * 0.32;
      const wOff = (i % 2 === 0 ? 1 : -1) * 0.03;
      addRibbon(
        [
          skullPt(0.42, phi, 0.04),
          skullPt(0.95, phi + wOff, 0.048),
          skullPt(1.48, phi - wOff * 0.6, 0.026),
        ],
        0.068,
        0.018,
        0.028,
        0.008,
        new THREE.Vector3(Math.sin(phi), 0.16, Math.cos(phi))
      );
    }
  } else if (config.hair === 7) {
    // 8. PERM / WAVY TWO BLOCK (ref: 24 layered bouncy S-curl perm locks wrapping front, top, sides, & full rounded back!)
    addScalpBase({
      fade: 'low',
      frontTheta: Math.PI * 0.27,
      templeTheta: Math.PI * 0.42,
      backTheta: Math.PI * 0.72,
      extraR: 0.018,
    });
    addBackShell({
      bottomY: -0.14,
      flare: 0.046,
      phiHalfSpan: 1.44,
      thickness: 0.06,
      waveAmt: 0.032,
      fluteFreq: 12,
      fluteAmp: 0.014,
    });
    // 24 sculpted bouncy S-curl perm locks wrapping 360° including full rounded nape back!
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const isFront = cosA > 0.25;
      const isBack = cosA < -0.2;
      const isTop = i % 3 === 0;
      const sx = Math.sin(angle) * (isTop ? 0.16 : 0.31);
      const sz = cosA * (isTop ? 0.14 : 0.27);
      const twist = (i % 2 === 0 ? 1 : -1) * 0.072;
      const startY = isTop ? 0.37 : 0.31;
      const endY = isFront
        ? 0.12 + (i % 2) * 0.035
        : isTop
          ? 0.3
          : isBack
            ? -0.12 + (i % 2) * 0.045
            : -0.02;
      addRibbon(
        [
          new THREE.Vector3(sx * 0.48, startY + 0.03, sz * 0.48),
          new THREE.Vector3(sx + twist, startY + 0.068, sz + (isFront ? 0.075 : isBack ? -0.04 : 0.02)),
          new THREE.Vector3(
            sx * 1.15 - twist,
            (startY + endY) * 0.5 + 0.03,
            sz * 1.16 + (isFront ? 0.1 : isBack ? -0.08 : 0.04)
          ),
          new THREE.Vector3(
            sx * 1.12 + twist * 0.6,
            endY,
            sz * 1.14 + (isFront ? 0.08 : isBack ? -0.06 : 0.03)
          ),
        ],
        0.076,
        0.024,
        0.038,
        0.012,
        new THREE.Vector3(Math.sin(angle), 0.5, cosA),
        0.55
      );
    }
  } else if (config.hair === 8) {
    // 9. WOLF CUT (bonus classic boy wolf cut)
    addScalpBase({
      frontTheta: Math.PI * 0.26,
      templeTheta: Math.PI * 0.42,
      backTheta: Math.PI * 0.72,
      extraR: 0.015,
    });
    addPartedCrown(0, 0.034, 0.012);
    for (const side of [-1, 1] as const) {
      addSideLock(
        side,
        [
          skullPt(0.42, side * 0.9, 0.045),
          skullPt(1.1, side * 1.1, 0.068),
          new THREE.Vector3(side * (rx + 0.095), -0.22, 0.11),
        ],
        0.078,
        0.018
      );
    }
    addBackShell({ bottomY: -0.36, flare: 0.09, phiHalfSpan: 1.4, thickness: 0.054, waveAmt: 0.02 });
    addBackDetailLocks(-0.38, 0.085, 7, 0.064, 0.022);
  } else if (config.hair === 9) {
    // 10. CLEAN QUIFF (bonus classic boy quiff)
    addScalpBase({
      fade: 'low',
      frontTheta: Math.PI * 0.24,
      templeTheta: Math.PI * 0.36,
      backTheta: Math.PI * 0.66,
    });
    for (let i = -2; i <= 2; i++) {
      const s = i * 0.078;
      addRibbon(
        [
          new THREE.Vector3(s, 0.26, 0.26 - Math.abs(i) * 0.03),
          new THREE.Vector3(s * 1.04, 0.46 - Math.abs(i) * 0.032, 0.1),
          new THREE.Vector3(s * 1.02, 0.36, -0.2),
        ],
        0.082,
        0.028,
        0.038,
        0.012,
        new THREE.Vector3(0, 1, 0.25),
        0.7
      );
    }

  // =========================================================================
  // ===================== 10 GIRL HAIRSTYLES (10..19) =======================
  // =========================================================================
  } else if (config.hair === 10) {
    // 1. LONG HAIR (ref WA0099 #1: clean center part, sleek straight curtains + smooth rounded U-hem back!)
    addScalpBase({
      frontTheta: Math.PI * 0.23,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.012,
      partPhi: 0,
      partNotch: 0.1,
    });
    addPartedCrown(0, 0.022);
    addGirlFrontSideDrape({ bottomY: -0.82, flare: 0.02, width: 0.098, zFront: 0.148, crownPuff: 0.016 });
    addBackShell({
      bottomY: -0.84,
      flare: 0.036,
      phiHalfSpan: 1.54,
      thickness: 0.06,
      wrapZForward: 0.06,
      fluteFreq: 13,
      fluteAmp: 0.012,
      hemDropFn: (absF) => -0.14 * Math.pow(Math.max(0, absF), 2.2), // smooth rounded U-hem!
    });
    addBackDetailLocks(-0.82, 0.034, 7, 0.072);
  } else if (config.hair === 11) {
    // 2. WOLF CUT LONG (ref WA0099 #2: shaggy crown + wispy bangs + flicked cheek spikes + pinched neck + flared spiky long back!)
    addScalpBase({
      frontTheta: Math.PI * 0.25,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.016,
      partPhi: 0,
      partNotch: 0.07,
    });
    addPartedCrown(0, 0.04, 0.018);
    // Airy choppy wispy bangs across upper forehead
    for (const phi of [-0.52, -0.26, -0.04, 0.16, 0.42]) {
      addRibbon(
        [skullPt(0.24, phi * 0.55, 0.042), skullPt(0.72, phi * 0.88, 0.06), skullPt(1.12, phi, 0.042)],
        0.048,
        0.01,
        0.022,
        0.006,
        new THREE.Vector3(Math.sin(phi) * 0.5, 0.22, 1),
        0.55
      );
    }
    // Signature fluffy shaggy outward-flicked cheek spikes!
    for (const side of [-1, 1] as const) {
      addSideLock(
        side,
        [
          new THREE.Vector3(side * 0.24, 0.27, 0.16),
          new THREE.Vector3(side * (rx + 0.098), 0.11, 0.17),
          new THREE.Vector3(side * (rx + 0.146), -0.04, 0.15),
        ],
        0.082,
        0.014,
        0.032
      );
      addSideLock(
        side,
        [
          new THREE.Vector3(side * 0.28, 0.18, 0.1),
          new THREE.Vector3(side * (rx + 0.114), -0.09, 0.11),
          new THREE.Vector3(side * (rx + 0.09), -0.24, 0.11),
        ],
        0.076,
        0.013,
        0.03
      );
    }
    // Pinched mid-neck tapering into dramatic flared shaggy spiky long tail front & back!
    addGirlFrontSideDrape({
      bottomY: -0.82,
      cheekPinch: true,
      curlIn: true,
      flare: 0.105,
      width: 0.094,
      zFront: 0.13,
      crownPuff: 0.03,
    });
    addBackShell({
      bottomY: -0.84,
      phiHalfSpan: 1.52,
      thickness: 0.06,
      waveAmt: 0.026,
      wrapZForward: 0.05,
      fluteFreq: 12,
      fluteAmp: 0.016,
      flareFn: (v) =>
        v < 0.42
          ? 0.072 * Math.sin((v / 0.42) * Math.PI * 0.85) // wide shaggy crown
          : v < 0.62
            ? 0.005 // iconic neck pinch!
            : 0.13 * Math.pow(Math.max(0, (v - 0.62) / 0.38), 1.05), // dramatic bottom wolf flare!
      hemDropFn: (absF) => -0.08 * Math.sin(absF * Math.PI * 0.9) + 0.06 * (1 - absF),
    });
    addBackDetailLocks(-0.22, 0.1, 7, 0.064, 0.022, false);
    addBackDetailLocks(-0.5, 0.098, 7, 0.062, 0.024, false);
    addBackDetailLocks(-0.84, 0.13, 9, 0.058, 0.03, false);
  } else if (config.hair === 12) {
    // 3. BUTTERFLY CUT (ref WA0099 #3: bouncy high center part + winged cheek/shoulder curls + multi-tiered outward-flipped C/U-curls across entire back!)
    addScalpBase({
      frontTheta: Math.PI * 0.23,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.016,
      partPhi: 0,
      partNotch: 0.1,
    });
    addPartedCrown(0, 0.048, 0.022);
    for (const side of [-1, 1] as const) {
      // Upper butterfly cheek wing curving out wide then curling cleanly back inward!
      addRibbon(
        [
          new THREE.Vector3(side * 0.045, 0.348, 0.18),
          new THREE.Vector3(side * 0.27, 0.265, 0.29),
          new THREE.Vector3(side * (rx + 0.128), -0.02, 0.185),
          new THREE.Vector3(side * (rx + 0.03), -0.22, 0.18),
        ],
        0.098,
        0.022,
        0.038,
        0.012,
        new THREE.Vector3(side * 0.65, 0.22, 0.72),
        0.48
      );
      // Lower sweeping shoulder butterfly wing curling inward at chest!
      addRibbon(
        [
          new THREE.Vector3(side * 0.24, 0.14, 0.13),
          new THREE.Vector3(side * (rx + 0.148), -0.24, 0.12),
          new THREE.Vector3(side * (rx + 0.134), -0.52, 0.1),
          new THREE.Vector3(side * (rx + 0.005), -0.71, 0.17),
        ],
        0.096,
        0.022,
        0.038,
        0.012,
        new THREE.Vector3(side * 0.8, 0.1, 0.56)
      );
    }
    addGirlFrontSideDrape({
      bottomY: -0.78,
      curlIn: true,
      flare: 0.11,
      width: 0.096,
      zFront: 0.135,
      crownPuff: 0.034,
    });
    addBackShell({
      bottomY: -0.78,
      phiHalfSpan: 1.56,
      thickness: 0.064,
      waveAmt: 0.032,
      wrapZForward: 0.06,
      fluteFreq: 13,
      fluteAmp: 0.016,
      flareFn: (v) =>
        0.06 * Math.sin(Math.min(1, v) * Math.PI * 0.9) +
        0.075 * Math.pow(Math.max(0, v), 1.4),
      hemDropFn: (absF) => -0.15 * Math.pow(Math.max(0, absF), 2.0), // plush U-hem!
    });
    // Multi-tiered thick layered outward-flipped C/U-curls across entire back
    addBackDetailLocks(-0.28, 0.095, 7, 0.072, 0.022, false);
    addBackDetailLocks(-0.52, 0.12, 7, 0.074, 0.026, false);
    addBackDetailLocks(-0.78, 0.122, 9, 0.072, 0.028, true);
  } else if (config.hair === 13) {
    // 4. CURTAIN BANGS (ref WA0099 #4: airy diagonal upside-down V bangs sweeping to cheekbones + sleek straight long rounded U-hem back!)
    addScalpBase({
      frontTheta: Math.PI * 0.23,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.012,
      partPhi: 0,
      partNotch: 0.09,
    });
    addPartedCrown(0, 0.028);
    // Airy wispy upside-down V curtain bangs curving down to cheekbones
    for (const side of [-1, 1] as const) {
      addRibbon(
        [
          new THREE.Vector3(side * 0.025, 0.32, 0.23),
          new THREE.Vector3(side * 0.15, 0.19, 0.33),
          new THREE.Vector3(side * 0.32, 0.01, 0.26),
        ],
        0.056,
        0.014,
        0.024,
        0.008,
        new THREE.Vector3(side * 0.45, 0.22, 1),
        0.48
      );
      addRibbon(
        [
          new THREE.Vector3(side * 0.075, 0.305, 0.215),
          new THREE.Vector3(side * 0.23, 0.145, 0.3),
          new THREE.Vector3(side * 0.37, -0.09, 0.2),
        ],
        0.058,
        0.014,
        0.024,
        0.007,
        new THREE.Vector3(side * 0.65, 0.15, 0.85),
        0.5
      );
    }
    addGirlFrontSideDrape({ bottomY: -0.82, flare: 0.026, width: 0.096, zFront: 0.148, crownPuff: 0.02 });
    addBackShell({
      bottomY: -0.84,
      flare: 0.038,
      phiHalfSpan: 1.54,
      thickness: 0.06,
      wrapZForward: 0.06,
      fluteFreq: 13,
      fluteAmp: 0.012,
      hemDropFn: (absF) => -0.14 * Math.pow(Math.max(0, absF), 2.2), // smooth rounded U-hem!
    });
    addBackDetailLocks(-0.82, 0.036, 7, 0.07, 0.006, false);
  } else if (config.hair === 14) {
    // 5. LONG BOB (LOB) (ref WA6201 #5: clean center part, straight shoulder-length curtains curving gently in, flat rounded square-U back!)
    addScalpBase({
      frontTheta: Math.PI * 0.23,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.014,
      partPhi: 0,
      partNotch: 0.1,
    });
    addPartedCrown(0, 0.026, 0.008);
    addGirlFrontSideDrape({
      bottomY: -0.34,
      curlIn: true,
      flare: 0.032,
      width: 0.096,
      zFront: 0.148,
      crownPuff: 0.018,
    });
    addBackShell({
      bottomY: -0.34,
      flare: 0.018,
      phiHalfSpan: 1.5,
      thickness: 0.062,
      wrapZForward: 0.055,
      fluteFreq: 14,
      fluteAmp: 0.01,
      flareFn: (v) => (v > 0.75 ? -0.02 * Math.pow(Math.max(0, (v - 0.75) / 0.25), 1.4) : 0.022),
      hemDropFn: (absF) => -0.035 * Math.pow(Math.max(0, absF), 3.0), // clean flat rounded square-U hem!
    });
    addBackDetailLocks(-0.34, 0.016, 7, 0.072, 0.004, true);
  } else if (config.hair === 15) {
    // 6. HUSH CUT (ref WA6201 #6: airy center part + slender cheek layers + feathered outward-flicked wing tips front & back!)
    addScalpBase({
      frontTheta: Math.PI * 0.24,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.013,
      partPhi: 0,
      partNotch: 0.08,
    });
    addPartedCrown(0, 0.03, 0.012);
    // Slender airy see-through Korean bangs across forehead
    for (const phi of [-0.5, -0.24, 0.0, 0.24, 0.5]) {
      addRibbon(
        [skullPt(0.24, phi * 0.5, 0.04), skullPt(0.72, phi * 0.86, 0.056), skullPt(1.1, phi, 0.04)],
        0.036,
        0.008,
        0.018,
        0.006,
        new THREE.Vector3(Math.sin(phi) * 0.5, 0.24, 1),
        0.52
      );
    }
    addGirlFrontSideDrape({
      bottomY: -0.68,
      cheekPinch: true,
      curlIn: false,
      flare: 0.085,
      width: 0.09,
      zFront: 0.142,
      crownPuff: 0.022,
    });
    for (const side of [-1, 1] as const) {
      // Feathered mid-length cheek layer flicking gently outward
      addSideLock(
        side,
        [
          new THREE.Vector3(side * 0.25, 0.2, 0.15),
          new THREE.Vector3(side * (rx + 0.052), -0.06, 0.15),
          new THREE.Vector3(side * (rx + 0.096), -0.32, 0.14),
        ],
        0.07,
        0.012,
        0.026
      );
      // Lower outward-flicked feather wing tip!
      addSideLock(
        side,
        [
          new THREE.Vector3(side * (rx + 0.03), -0.28, 0.08),
          new THREE.Vector3(side * (rx + 0.068), -0.5, 0.07),
          new THREE.Vector3(side * (rx + 0.122), -0.62, 0.06),
        ],
        0.066,
        0.012,
        0.024
      );
    }
    addBackShell({
      bottomY: -0.68,
      phiHalfSpan: 1.5,
      thickness: 0.058,
      waveAmt: 0.018,
      wrapZForward: 0.05,
      fluteFreq: 14,
      fluteAmp: 0.013,
      flareFn: (v) =>
        v < 0.55
          ? 0.042 * Math.sin((v / 0.55) * Math.PI * 0.9)
          : 0.115 * Math.pow(Math.max(0, (v - 0.55) / 0.45), 1.25), // feathered outward flip!
      hemDropFn: (absF) => -0.09 * Math.pow(Math.max(0, absF), 1.8),
    });
    addBackDetailLocks(-0.42, 0.075, 7, 0.056, 0.018, false);
    addBackDetailLocks(-0.68, 0.115, 9, 0.054, 0.022, false);
  } else if (config.hair === 16) {
    // 7. WOLF CUT MEDIUM (ref WA6201 #7: medium choppy shaggy crown + wispy bangs + flicked side spikes + pinched neck + flared spiky ends!)
    addScalpBase({
      frontTheta: Math.PI * 0.25,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.016,
      partPhi: 0,
      partNotch: 0.07,
    });
    addPartedCrown(0, 0.042, 0.02);
    // Choppy wispy medium wolf bangs
    for (const phi of [-0.54, -0.28, -0.02, 0.22, 0.48]) {
      addRibbon(
        [skullPt(0.24, phi * 0.55, 0.042), skullPt(0.74, phi * 0.88, 0.06), skullPt(1.14, phi, 0.042)],
        0.05,
        0.01,
        0.022,
        0.006,
        new THREE.Vector3(Math.sin(phi) * 0.5, 0.2, 1),
        0.55
      );
    }
    // Signature fluffy shaggy cheek spikes flaring outward
    for (const side of [-1, 1] as const) {
      addSideLock(
        side,
        [
          new THREE.Vector3(side * 0.24, 0.26, 0.15),
          new THREE.Vector3(side * (rx + 0.105), 0.1, 0.16),
          new THREE.Vector3(side * (rx + 0.15), -0.05, 0.14),
        ],
        0.082,
        0.014,
        0.032
      );
      addSideLock(
        side,
        [
          new THREE.Vector3(side * 0.28, 0.14, 0.09),
          new THREE.Vector3(side * (rx + 0.118), -0.14, 0.1),
          new THREE.Vector3(side * (rx + 0.105), -0.34, 0.1),
        ],
        0.078,
        0.013,
        0.03
      );
    }
    addGirlFrontSideDrape({
      bottomY: -0.58,
      cheekPinch: true,
      curlIn: false,
      flare: 0.125,
      width: 0.094,
      zFront: 0.13,
      crownPuff: 0.032,
    });
    addBackShell({
      bottomY: -0.58,
      phiHalfSpan: 1.52,
      thickness: 0.06,
      waveAmt: 0.028,
      wrapZForward: 0.05,
      fluteFreq: 12,
      fluteAmp: 0.017,
      flareFn: (v) =>
        v < 0.45
          ? 0.078 * Math.sin((v / 0.45) * Math.PI * 0.85) // wide shaggy crown
          : v < 0.65
            ? 0.008 // clean neck pinch
            : 0.138 * Math.pow(Math.max(0, (v - 0.65) / 0.35), 1.05), // flared spiky medium ends!
      hemDropFn: (absF) => -0.07 * Math.sin(absF * Math.PI * 0.9) + 0.05 * (1 - absF),
    });
    addBackDetailLocks(-0.2, 0.105, 7, 0.064, 0.022, false);
    addBackDetailLocks(-0.58, 0.14, 9, 0.06, 0.028, false);
  } else if (config.hair === 17) {
    // 8. CURTAIN MEDIUM (ref WA6201 #8: center part + smooth cheek-length curtains + sleek medium rounded U-hem back w/ gentle inward curve!)
    addScalpBase({
      frontTheta: Math.PI * 0.23,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.014,
      partPhi: 0,
      partNotch: 0.1,
    });
    addPartedCrown(0, 0.03, 0.01);
    for (const side of [-1, 1] as const) {
      addRibbon(
        [
          new THREE.Vector3(side * 0.035, 0.34, 0.2),
          new THREE.Vector3(side * 0.22, 0.22, 0.31),
          new THREE.Vector3(side * (rx + 0.036), -0.04, 0.23),
          new THREE.Vector3(side * (rx + 0.018), -0.24, 0.16),
        ],
        0.08,
        0.022,
        0.03,
        0.01,
        new THREE.Vector3(side * 0.58, 0.2, 0.8),
        0.48
      );
    }
    addGirlFrontSideDrape({
      bottomY: -0.54,
      curlIn: true,
      flare: 0.045,
      width: 0.096,
      zFront: 0.148,
      crownPuff: 0.022,
    });
    addBackShell({
      bottomY: -0.54,
      phiHalfSpan: 1.52,
      thickness: 0.06,
      wrapZForward: 0.06,
      fluteFreq: 13,
      fluteAmp: 0.012,
      flareFn: (v) =>
        v > 0.72
          ? 0.028 - 0.045 * Math.pow(Math.max(0, (v - 0.72) / 0.28), 1.35) // gentle inward curve at hem!
          : 0.036 * Math.sin(Math.min(1, v) * Math.PI * 0.85),
      hemDropFn: (absF) => -0.1 * Math.pow(Math.max(0, absF), 2.1), // sleek rounded U-hem!
    });
    addBackDetailLocks(-0.54, 0.024, 7, 0.068, 0.008, true);
  } else if (config.hair === 18) {
    // 9. SIDE PART (deep asymmetric side part sweeping smoothly across forehead & right cheek + sleek long hair!)
    addScalpBase({
      frontTheta: Math.PI * 0.23,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.012,
      partPhi: -0.38,
      partNotch: 0.11,
    });
    addPartedCrown(-0.12, 0.028);
    // Signature glossy diagonal sweep from deep left part across forehead down right cheek!
    addRibbon(
      [
        new THREE.Vector3(-0.11, 0.335, 0.2),
        new THREE.Vector3(0.08, 0.24, 0.335),
        new THREE.Vector3(0.31, 0.04, 0.275),
        new THREE.Vector3(rx + 0.02, -0.22, 0.16),
      ],
      0.092,
      0.028,
      0.032,
      0.012,
      new THREE.Vector3(0.35, 0.22, 1),
      0.46
    );
    addGirlFrontSideDrape({
      bottomY: -0.8,
      partX: -0.06,
      flare: 0.028,
      width: 0.096,
      zFront: 0.145,
      crownPuff: 0.02,
    });
    addBackShell({
      bottomY: -0.82,
      flare: 0.038,
      phiHalfSpan: 1.54,
      thickness: 0.06,
      wrapZForward: 0.06,
      fluteFreq: 13,
      fluteAmp: 0.012,
      hemDropFn: (absF) => -0.14 * Math.pow(Math.max(0, absF), 2.2),
    });
  } else {
    // 10. HIGH PONYTAIL (bonus classic girl ponytail!)
    addScalpBase({
      frontTheta: Math.PI * 0.26,
      templeTheta: Math.PI * 0.44,
      backTheta: Math.PI * 0.72,
      extraR: 0.012,
    });
    for (const phi of [-0.52, -0.22, 0.04, 0.28, 0.54]) {
      addRibbon(
        [skullPt(0.24, phi * 0.5, 0.042), skullPt(0.72, phi * 0.88, 0.056), skullPt(1.12, phi, 0.042)],
        0.05,
        0.012,
        0.024,
        0.007,
        new THREE.Vector3(Math.sin(phi) * 0.5, 0.22, 1),
        0.58
      );
    }
    const scrunchie = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.042, 10, 18),
      new THREE.MeshStandardMaterial({ color: 0xffd600, roughness: 0.45 })
    );
    scrunchie.position.set(0, 0.27, -0.34);
    scrunchie.rotation.x = Math.PI / 2 - 0.38;
    headGroup.add(scrunchie);
    const offs: Array<[number, number, number]> = [
      [0, 0, 0.105], [-0.08, -0.02, 0.08], [0.08, -0.02, 0.08], [-0.04, -0.05, 0.075], [0.04, -0.05, 0.075],
    ];
    for (const [ox, oz, w] of offs) {
      addRibbon(
        [
          new THREE.Vector3(ox * 0.4, 0.26, -0.32),
          new THREE.Vector3(ox * 0.9, 0.38, -0.5 + oz),
          new THREE.Vector3(ox * 1.4, 0.06, -0.62 + oz),
          new THREE.Vector3(ox * 0.95, -0.34, -0.5 + oz),
        ],
        w,
        0.018,
        0.038,
        0.01,
        new THREE.Vector3(ox * 0.4, 0.25, -1)
      );
    }
  }

  // ---------------- 18 3D ACCESSORIES (Earphone, Headphone, Glasses, Hats & More!) ----------------
  if (config.accessory === 1) {
    // Earphone Kabel (in-ear white buds + thin curved cables hanging down neck!)
    const budMat = whiteMat;
    for (const side of [-1, 1]) {
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), budMat);
      bud.position.set(side * (rx + 0.01), -0.02, 0.02);
      const wireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * (rx + 0.01), -0.04, 0.03),
        new THREE.Vector3(side * 0.27, -0.24, 0.14),
        new THREE.Vector3(side * 0.08, -0.44, 0.22),
      ]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 12, 0.012, 6, false), budMat);
      headGroup.add(bud, wire);
    }
  } else if (config.accessory === 2) {
    // Earphone TWS (sleek modern wireless earbuds with stems!)
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), whiteMat);
      pod.position.set(side * (rx + 0.012), -0.015, 0.02);
      const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.082, 4, 8), whiteMat);
      stem.position.set(side * (rx + 0.016), -0.075, 0.045);
      stem.rotation.x = -0.35;
      headGroup.add(pod, stem);
    }
  } else if (config.accessory === 3) {
    // Headphone Pro (chunky gamer headphones with glowing cyan rings!)
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.044, 10, 24, Math.PI), darkMat);
    band.position.set(0, 0.04, 0);
    headGroup.add(band);
    const accentMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.095, 16), darkMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.42, 0.02, 0);
      const glow = new THREE.Mesh(new THREE.RingGeometry(0.068, 0.098, 16), accentMat);
      glow.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      glow.position.set(side * 0.472, 0.02, 0);
      headGroup.add(cup, glow);
    }
  } else if (config.accessory === 4) {
    // Kacamata Hitam
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x0b0f1c, roughness: 0.12, metalness: 0.65 });
    const bridge = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.032, 0.03, 2, 0.01), darkMat);
    bridge.position.set(0, 0.032, rz + 0.04);
    const lLens = new THREE.Mesh(new RoundedBoxGeometry(0.185, 0.12, 0.04, 3, 0.03), lensMat);
    lLens.position.set(-0.125, 0.008, rz + 0.048);
    const rLens = lLens.clone();
    rLens.position.x = 0.125;
    headGroup.add(bridge, lLens, rLens);
  } else if (config.accessory === 5) {
    // Kacamata Bulat Emas
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xffd600, roughness: 0.28, metalness: 0.65 });
    const lRing = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.017, 10, 20), frameMat);
    lRing.position.set(-0.125, -0.005, rz + 0.038);
    const rRing = lRing.clone();
    rRing.position.x = 0.125;
    const mid = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.02), frameMat);
    mid.position.set(0, 0.005, rz + 0.038);
    headGroup.add(lRing, rRing, mid);
  } else if (config.accessory === 6) {
    // Kacamata Cyber Neon Visor
    const visor = new THREE.Mesh(
      new RoundedBoxGeometry(0.54, 0.135, 0.06, 3, 0.035),
      new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x0088cc, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.88 })
    );
    visor.position.set(0, 0.015, rz + 0.05);
    const frame = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.034, 0.05, 2, 0.01), darkMat);
    frame.position.set(0, 0.075, rz + 0.045);
    headGroup.add(visor, frame);
  } else if (config.accessory === 7 || config.accessory === 13) {
    // Topi Cap (7) & Topi Snapback (13)
    const isSnap = config.accessory === 13;
    const capMat = new THREE.MeshStandardMaterial({ color: isSnap ? 0x181c26 : 0xe60012, roughness: 0.52 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius + 0.088, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.48),
      capMat
    );
    crown.scale.set(1.06, 1.0, 0.99);
    crown.position.set(0, 0.09, -0.01);
    const brim = new THREE.Mesh(
      new RoundedBoxGeometry(0.54, 0.042, 0.32, 2, 0.015),
      isSnap ? new THREE.MeshStandardMaterial({ color: 0xffd600, roughness: 0.45 }) : capMat
    );
    brim.position.set(0, 0.19, isSnap ? 0.36 : 0.35);
    brim.rotation.x = isSnap ? 0.0 : 0.14;
    headGroup.add(crown, brim);
  } else if (config.accessory === 8) {
    // Kupluk Beanie
    const beanieMat = new THREE.MeshStandardMaterial({ color: 0x0070ff, roughness: 0.78 });
    const hat = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius + 0.088, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      beanieMat
    );
    hat.scale.set(1.06, 1.04, 0.99);
    hat.position.set(0, 0.08, -0.01);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(headRadius + 0.068, 0.06, 10, 24), beanieMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.scale.set(1.05, 0.98, 1);
    cuff.position.set(0, 0.18, -0.01);
    headGroup.add(hat, cuff);
  } else if (config.accessory === 9) {
    // Bucket Hat
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.43, 0.24, 22), hatMat);
    crown.position.set(0, 0.32, -0.01);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 0.11, 24, 1, true), hatMat);
    brim.material.side = THREE.DoubleSide;
    brim.position.set(0, 0.18, -0.01);
    headGroup.add(crown, brim);
  } else if (config.accessory === 10) {
    // Masker Street
    const mask = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.19, 0.12, 3, 0.05),
      darkMat
    );
    mask.position.set(0, -0.15, rz - 0.01);
    headGroup.add(mask);
  } else if (config.accessory === 11) {
    // Bandana Sport
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xe6223b, roughness: 0.5 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(headRadius + 0.048, 0.042, 10, 26), bandMat);
    band.rotation.x = Math.PI / 2;
    band.scale.set(1.06, 0.99, 1);
    band.position.set(0, 0.16, -0.01);
    headGroup.add(band);
    for (const s of [-1, 1]) {
      const tail = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.22, 0.025, 2, 0.01), bandMat);
      tail.position.set(s * 0.06, 0.06, -0.44);
      tail.rotation.z = s * 0.25;
      tail.rotation.x = 0.25;
      headGroup.add(tail);
    }
  } else if (config.accessory === 12) {
    // Mahkota Emas
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd600, emissive: 0x805000, emissiveIntensity: 0.25, roughness: 0.22, metalness: 0.78 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.13, 14), goldMat);
    base.position.set(0, 0.44, 0);
    headGroup.add(base);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.16, 8), goldMat);
      point.position.set(Math.cos(a) * 0.17, 0.55, Math.sin(a) * 0.17);
      headGroup.add(point);
    }
  } else if (config.accessory === 14) {
    // Pita Besar (CEWE)
    const bowMat = new THREE.MeshStandardMaterial({ color: 0xff2d82, roughness: 0.38 });
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), bowMat);
    knot.position.set(0, 0.42, 0.06);
    const lWing = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.16, 0.07, 3, 0.03), bowMat);
    lWing.position.set(-0.15, 0.43, 0.06);
    lWing.rotation.z = 0.24;
    const rWing = lWing.clone();
    rWing.position.x = 0.15;
    rWing.rotation.z = -0.24;
    headGroup.add(knot, lWing, rWing);
  } else if (config.accessory === 15) {
    // Telinga Kucing (CEWE)
    const innerMat = new THREE.MeshStandardMaterial({ color: 0xff9ec7, roughness: 0.5 });
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.23, 8), hairMat);
      ear.position.set(side * 0.22, 0.4, 0.02);
      ear.rotation.z = side * -0.3;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.14, 8), innerMat);
      inner.position.set(side * 0.22, 0.38, 0.068);
      inner.rotation.z = side * -0.3;
      headGroup.add(ear, inner);
    }
  } else if (config.accessory === 16) {
    // Bando Kelinci (CEWE)
    const innerMat = new THREE.MeshStandardMaterial({ color: 0xffb3d9, roughness: 0.5 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.03, 10, 24, Math.PI), whiteMat);
    band.position.set(0, 0.05, 0);
    headGroup.add(band);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.3, 6, 12), whiteMat);
      ear.position.set(side * 0.16, 0.58, 0);
      ear.rotation.z = side * -0.14;
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.2, 4, 8), innerMat);
      inner.position.set(side * 0.16, 0.56, 0.042);
      inner.rotation.z = side * -0.14;
      headGroup.add(ear, inner);
    }
  } else if (config.accessory === 17) {
    // Halo Malaikat (CEWE)
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.034, 12, 26), new THREE.MeshBasicMaterial({ color: 0xffe44d }));
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.6, 0);
    headGroup.add(halo);
  }

  // ---------------- FLOATING NAME STICKER ----------------
  const labelMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 2.34, 0);
  labelSprite.scale.set(1.85, 0.72, 1);
  labelSprite.renderOrder = 14;
  group.add(labelSprite);

  const cachedFaceKey = `v3|${config.face}|${skin.hex}|${skin.blushHex}|${hairCol.hex}|${isGirl ? 'f' : 'm'}`;
  const cachedHairKey = `hair|${hairCol.hex}`;
  const cachedPatKey = `pat|${config.pattern}|${topCol.hex}`;

  const rig: AvatarRig = {
    group,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    ringMesh,
    ringMat,
    labelSprite,
    labelMat,
    phaseOffset,
    avatarCode,
    lastLabelKey: '',
    setLabel(name, statusText, statusColor, isSelf) {
      const key = `${name}|${statusText ?? ''}|${statusColor}|${isSelf}`;
      if (key === rig.lastLabelKey) return;
      rig.lastLabelKey = key;
      const prevMap = rig.labelMat.map;
      rig.labelMat.map = createPlayerLabelTexture(name, statusText, statusColor, isSelf);
      rig.labelSprite.scale.set(1.85, statusText ? 0.72 : 0.46, 1);
      rig.labelMat.needsUpdate = true;
      prevMap?.dispose();
    },
    setOpacity(alpha) {
      ringMat.opacity = showFloorRing ? 0.78 * alpha : 0;
      labelMat.opacity = alpha;
    },
    setPose(mode, elapsed) {
      const t = elapsed + phaseOffset;
      if (mode === 'sit') {
        bodyGroup.position.y = 0.08;
        leftLeg.rotation.x = -Math.PI / 2 + 0.15;
        rightLeg.rotation.x = -Math.PI / 2 + 0.15;
        leftArm.rotation.x = -0.35 + Math.sin(t * 2.5) * 0.08;
        rightArm.rotation.x = -0.35 - Math.sin(t * 2.5) * 0.08;
        leftArm.rotation.z = -0.18;
        rightArm.rotation.z = 0.18;
        headGroup.rotation.z = Math.sin(t * 1.8) * 0.05;
        labelSprite.position.y = 2.08;
        ringMesh.visible = false;
      } else if (mode === 'dance') {
        const swing = Math.sin(t * 9.5);
        bodyGroup.position.y = Math.abs(Math.sin(t * 9.5)) * 0.14;
        leftLeg.rotation.x = swing * 0.55;
        rightLeg.rotation.x = -swing * 0.55;
        leftArm.rotation.x = -swing * 0.7 - 0.35;
        rightArm.rotation.x = swing * 0.7 - 0.35;
        leftArm.rotation.z = -0.35;
        rightArm.rotation.z = 0.35;
        headGroup.rotation.z = Math.sin(t * 4.7) * 0.09;
        labelSprite.position.y = 2.34 + bodyGroup.position.y * 0.4;
        ringMesh.visible = showFloorRing;
      } else if (mode === 'eliminated') {
        bodyGroup.position.y = 0;
        leftLeg.rotation.x = 0;
        rightLeg.rotation.x = 0;
        leftArm.rotation.x = 0.12;
        rightArm.rotation.x = 0.12;
        leftArm.rotation.z = -0.1;
        rightArm.rotation.z = 0.1;
        headGroup.rotation.x = 0.22;
        headGroup.rotation.z = 0;
        labelSprite.position.y = 2.26;
        ringMesh.visible = showFloorRing;
      } else {
        bodyGroup.position.y = Math.sin(t * 2.8) * 0.032;
        leftLeg.rotation.x = 0;
        rightLeg.rotation.x = 0;
        leftArm.rotation.x = Math.sin(t * 2.2) * 0.08;
        rightArm.rotation.x = -Math.sin(t * 2.2) * 0.08;
        leftArm.rotation.z = -0.14;
        rightArm.rotation.z = 0.14;
        headGroup.rotation.x = 0;
        headGroup.rotation.z = Math.sin(t * 1.4) * 0.038;
        labelSprite.position.y = 2.34 + Math.sin(t * 2.6) * 0.035;
        ringMesh.visible = showFloorRing;
      }
    },
    dispose() {
      rig.labelMat.map?.dispose();
      rig.labelMat.dispose();
      const sharedSet = new Set<THREE.Texture | undefined>([
        faceTextureCache.get(cachedFaceKey),
        hairTex,
        hairBaseTex,
        fadeLowTex,
        fadeMidTex,
        patternTextureCache.get(cachedPatKey),
      ]);
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m instanceof THREE.MeshStandardMaterial && m.map && sharedSet.has(m.map)) {
              m.dispose();
              return;
            }
            if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) {
              m.map?.dispose();
            }
            m.dispose();
          });
        }
      });
    },
  };

  return rig;
}
