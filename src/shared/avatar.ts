export type AvatarGender = 'm' | 'f';

export interface AvatarConfig {
  gender: AvatarGender; // m = cowo, f = cewe
  skin: number; // 0..9
  hair: number; // 0..19 (0..9 cowo, 10..19 cewe)
  hairColor: number; // 0..13
  top: number; // 0..11 (0..9 unisex, 10..11 cewe)
  topColor: number; // 0..13
  pattern: number; // 0..9
  bottom: number; // 0..13 (0..9 unisex pants/shorts, 10..13 cewe skirts)
  bottomColor: number; // 0..11
  shoes: number; // 0..9
  shoeColor: number; // 0..9
  accessory: number; // 0..17
  face: number; // 0..13
}

export type StoreItemCategory =
  | 'hair'
  | 'hairColor'
  | 'top'
  | 'topColor'
  | 'pattern'
  | 'bottom'
  | 'bottomColor'
  | 'shoes'
  | 'shoeColor'
  | 'acc'
  | 'face';

export interface AvatarSkinOption {
  id: number;
  label: string;
  hex: string;
  blushHex: string;
}

export interface AvatarColorOption {
  id: number;
  label: string;
  hex: string;
  price: number;
}

export interface AvatarItemOption {
  id: number;
  label: string;
  price: number;
  tag: 'COWO' | 'CEWE' | 'UNISEX';
}

// 10 Skin Tones (all free)
export const AVATAR_SKINS: AvatarSkinOption[] = [
  { id: 0, label: 'Porcelain', hex: '#FFE9DE', blushHex: '#FFA1B8' },
  { id: 1, label: 'Ivory', hex: '#FFDFCE', blushHex: '#FF98B0' },
  { id: 2, label: 'Cerah', hex: '#FAD1B2', blushHex: '#F98DA5' },
  { id: 3, label: 'Peach', hex: '#F5C49E', blushHex: '#F4879B' },
  { id: 4, label: 'Hangat', hex: '#EEB589', blushHex: '#EC7E91' },
  { id: 5, label: 'Honey', hex: '#E1A472', blushHex: '#E07484' },
  { id: 6, label: 'Sawo', hex: '#CF9062', blushHex: '#D16A78' },
  { id: 7, label: 'Karamel', hex: '#B4744B', blushHex: '#BE5F6B' },
  { id: 8, label: 'Cokelat', hex: '#8F5838', blushHex: '#A64D57' },
  { id: 9, label: 'Ebony', hex: '#693D26', blushHex: '#8C3F49' },
];

// 20 Hairstyles (10 COWO + 10 CEWE) — ids strictly match array index!
export const AVATAR_HAIR_STYLES: AvatarItemOption[] = [
  // COWO (0..9) — 8 gaya request utama + 2 favorit klasik
  { id: 0, label: 'Mullet', price: 0, tag: 'COWO' },
  { id: 1, label: 'Two Block', price: 0, tag: 'COWO' },
  { id: 2, label: 'Comma Hair', price: 150, tag: 'COWO' },
  { id: 3, label: 'Taper Fade', price: 0, tag: 'COWO' },
  { id: 4, label: 'French Crop', price: 150, tag: 'COWO' },
  { id: 5, label: 'Curtain Hair', price: 180, tag: 'COWO' },
  { id: 6, label: 'Low Fade', price: 150, tag: 'COWO' },
  { id: 7, label: 'Perm Wavy', price: 220, tag: 'COWO' },
  { id: 8, label: 'Wolf Cut', price: 200, tag: 'COWO' },
  { id: 9, label: 'Clean Quiff', price: 180, tag: 'COWO' },
  // CEWE (10..19) — 8 gaya tampilan depan/belakang terbaru + 2 favorit klasik
  { id: 10, label: 'Long Hair', price: 0, tag: 'CEWE' },
  { id: 11, label: 'Wolf Cut Long', price: 240, tag: 'CEWE' },
  { id: 12, label: 'Butterfly Cut', price: 260, tag: 'CEWE' },
  { id: 13, label: 'Curtain Bangs', price: 180, tag: 'CEWE' },
  { id: 14, label: 'Long Bob (Lob)', price: 180, tag: 'CEWE' },
  { id: 15, label: 'Hush Cut', price: 240, tag: 'CEWE' },
  { id: 16, label: 'Wolf Cut Medium', price: 240, tag: 'CEWE' },
  { id: 17, label: 'Curtain Medium', price: 200, tag: 'CEWE' },
  { id: 18, label: 'Side Part', price: 0, tag: 'CEWE' },
  { id: 19, label: 'High Ponytail', price: 0, tag: 'CEWE' },
];

// 14 Hair Colors
export const AVATAR_HAIR_COLORS: AvatarColorOption[] = [
  { id: 0, label: 'Hitam', hex: '#1C1F2B', price: 0 },
  { id: 1, label: 'Espresso', hex: '#3B241A', price: 0 },
  { id: 2, label: 'Cokelat', hex: '#683E26', price: 0 },
  { id: 3, label: 'Caramel', hex: '#A46438', price: 120 },
  { id: 4, label: 'Pirang', hex: '#E8BE5A', price: 0 },
  { id: 5, label: 'Auburn', hex: '#9E3326', price: 150 },
  { id: 6, label: 'Silver', hex: '#CBD5E1', price: 180 },
  { id: 7, label: 'Putih Salju', hex: '#F1F5F9', price: 200 },
  { id: 8, label: 'Pink Pastel', hex: '#FF8BC6', price: 180 },
  { id: 9, label: 'Biru Laut', hex: '#288CFF', price: 180 },
  { id: 10, label: 'Cherry', hex: '#D91E36', price: 200 },
  { id: 11, label: 'Lavender', hex: '#A78BFA', price: 200 },
  { id: 12, label: 'Mint', hex: '#3AD6BE', price: 220 },
  { id: 13, label: 'Peach', hex: '#FF9860', price: 180 },
];

// 12 Tops (10 UNISEX for Cowo + 2 extra for Cewe = 10 Cowo, 12 Cewe)
export const AVATAR_TOPS: AvatarItemOption[] = [
  { id: 0, label: 'Kaos Pendek', price: 0, tag: 'UNISEX' },
  { id: 1, label: 'Lengan Panjang', price: 0, tag: 'UNISEX' },
  { id: 2, label: 'Hoodie Street', price: 0, tag: 'UNISEX' },
  { id: 3, label: 'Jaket Varsity', price: 240, tag: 'UNISEX' },
  { id: 4, label: 'Jaket Hoodie Zip', price: 220, tag: 'UNISEX' },
  { id: 5, label: 'Jaket Bomber', price: 260, tag: 'UNISEX' },
  { id: 6, label: 'Kemeja Flanel', price: 180, tag: 'UNISEX' },
  { id: 7, label: 'Sweater Rajut', price: 200, tag: 'UNISEX' },
  { id: 8, label: 'Blazer Keren', price: 320, tag: 'UNISEX' },
  { id: 9, label: 'Jersey Sport', price: 180, tag: 'UNISEX' },
  { id: 10, label: 'Cardigan Lucu', price: 220, tag: 'CEWE' },
  { id: 11, label: 'Blouse Pita', price: 240, tag: 'CEWE' },
];

// 14 Top Colors
export const AVATAR_OUTFIT_COLORS: AvatarColorOption[] = [
  { id: 0, label: 'Merah', hex: '#E6223B', price: 0 },
  { id: 1, label: 'Biru', hex: '#1478FF', price: 0 },
  { id: 2, label: 'Kuning', hex: '#FFC800', price: 0 },
  { id: 3, label: 'Hijau', hex: '#00C468', price: 0 },
  { id: 4, label: 'Pink', hex: '#FF6BA8', price: 0 },
  { id: 5, label: 'Ungu', hex: '#7C4DFF', price: 100 },
  { id: 6, label: 'Hitam', hex: '#222736', price: 100 },
  { id: 7, label: 'Putih', hex: '#F1F5F9', price: 100 },
  { id: 8, label: 'Cyan', hex: '#00BCD4', price: 120 },
  { id: 9, label: 'Oranye', hex: '#FF7024', price: 120 },
  { id: 10, label: 'Navy', hex: '#193566', price: 100 },
  { id: 11, label: 'Sage', hex: '#7DA88A', price: 120 },
  { id: 12, label: 'Cream', hex: '#EFE2CB', price: 100 },
  { id: 13, label: 'Maroon', hex: '#7A1C33', price: 140 },
];

// 10 Outfit Patterns / Motifs (rendered via crisp procedural CanvasTexture!)
export const AVATAR_PATTERNS: AvatarItemOption[] = [
  { id: 0, label: 'Polos', price: 0, tag: 'UNISEX' },
  { id: 1, label: 'Garis Horisontal', price: 120, tag: 'UNISEX' },
  { id: 2, label: 'Garis Vertikal', price: 120, tag: 'UNISEX' },
  { id: 3, label: 'Kotak Flanel', price: 150, tag: 'UNISEX' },
  { id: 4, label: 'Polkadot', price: 120, tag: 'UNISEX' },
  { id: 5, label: 'Bintang', price: 180, tag: 'UNISEX' },
  { id: 6, label: 'Api Street', price: 220, tag: 'UNISEX' },
  { id: 7, label: 'Tie-Dye', price: 240, tag: 'UNISEX' },
  { id: 8, label: 'Kamuflase', price: 200, tag: 'UNISEX' },
  { id: 9, label: 'Petir Neon', price: 220, tag: 'UNISEX' },
];

// 14 Bottoms (10 UNISEX pants & shorts + 4 CEWE skirts!)
export const AVATAR_BOTTOMS: AvatarItemOption[] = [
  { id: 0, label: 'Celana Panjang', price: 0, tag: 'UNISEX' },
  { id: 1, label: 'Celana Jeans', price: 0, tag: 'UNISEX' },
  { id: 2, label: 'Celana Cargo', price: 180, tag: 'UNISEX' },
  { id: 3, label: 'Celana Jogger', price: 150, tag: 'UNISEX' },
  { id: 4, label: 'Celana Chino', price: 160, tag: 'UNISEX' },
  { id: 5, label: 'Celana Track', price: 180, tag: 'UNISEX' },
  { id: 6, label: 'Celana Baggy', price: 200, tag: 'UNISEX' },
  { id: 7, label: 'Celana Pendek', price: 0, tag: 'UNISEX' },
  { id: 8, label: 'Shorts Sport', price: 120, tag: 'UNISEX' },
  { id: 9, label: 'Shorts Denim', price: 140, tag: 'UNISEX' },
  { id: 10, label: 'Rok Mini', price: 0, tag: 'CEWE' },
  { id: 11, label: 'Rok Plisket', price: 180, tag: 'CEWE' },
  { id: 12, label: 'Rok Panjang', price: 200, tag: 'CEWE' },
  { id: 13, label: 'Rok Denim', price: 180, tag: 'CEWE' },
];

// 12 Bottom Colors
export const AVATAR_BOTTOM_COLORS: AvatarColorOption[] = [
  { id: 0, label: 'Hitam', hex: '#1E2432', price: 0 },
  { id: 1, label: 'Biru Jeans', hex: '#2B5696', price: 0 },
  { id: 2, label: 'Light Denim', hex: '#6F99C9', price: 0 },
  { id: 3, label: 'Abu-Abu', hex: '#5D6678', price: 0 },
  { id: 4, label: 'Khaki', hex: '#B89B74', price: 100 },
  { id: 5, label: 'Putih', hex: '#F1F5F9', price: 100 },
  { id: 6, label: 'Army', hex: '#4B5B40', price: 120 },
  { id: 7, label: 'Navy', hex: '#182C54', price: 100 },
  { id: 8, label: 'Merah', hex: '#C62839', price: 120 },
  { id: 9, label: 'Pink', hex: '#F472B6', price: 120 },
  { id: 10, label: 'Cream', hex: '#E6D8C2', price: 100 },
  { id: 11, label: 'Ungu', hex: '#6D44B8', price: 140 },
];

// 10 Shoe Models
export const AVATAR_SHOES: AvatarItemOption[] = [
  { id: 0, label: 'Sneaker Low', price: 0, tag: 'UNISEX' },
  { id: 1, label: 'High-Top', price: 150, tag: 'UNISEX' },
  { id: 2, label: 'Running Sport', price: 160, tag: 'UNISEX' },
  { id: 3, label: 'Loafers', price: 180, tag: 'UNISEX' },
  { id: 4, label: 'Boots Keren', price: 240, tag: 'UNISEX' },
  { id: 5, label: 'Slip-On', price: 100, tag: 'UNISEX' },
  { id: 6, label: 'Platform', price: 200, tag: 'UNISEX' },
  { id: 7, label: 'Sandal Slide', price: 100, tag: 'UNISEX' },
  { id: 8, label: 'Skater Shoe', price: 180, tag: 'UNISEX' },
  { id: 9, label: 'Basket Pro', price: 260, tag: 'UNISEX' },
];

// 10 Shoe Colors
export const AVATAR_SHOE_COLORS: AvatarColorOption[] = [
  { id: 0, label: 'Putih', hex: '#F1F5F9', price: 0 },
  { id: 1, label: 'Hitam', hex: '#181C26', price: 0 },
  { id: 2, label: 'Merah', hex: '#E6223B', price: 0 },
  { id: 3, label: 'Biru', hex: '#1478FF', price: 0 },
  { id: 4, label: 'Kuning', hex: '#FFD600', price: 100 },
  { id: 5, label: 'Pink', hex: '#FF6BA8', price: 100 },
  { id: 6, label: 'Hijau', hex: '#10B981', price: 100 },
  { id: 7, label: 'Ungu', hex: '#8B5CF6', price: 120 },
  { id: 8, label: 'Cokelat', hex: '#7A4A2E', price: 100 },
  { id: 9, label: 'Oranye', hex: '#FF6D24', price: 100 },
];

// 18 Accessories (14 available to COWO, 17 available to CEWE — Earphone, Headphone, Glasses, Hats & more!)
export const AVATAR_ACCESSORIES: AvatarItemOption[] = [
  { id: 0, label: 'Polos', price: 0, tag: 'UNISEX' },
  { id: 1, label: 'Earphone Kabel', price: 180, tag: 'UNISEX' },
  { id: 2, label: 'Earphone TWS', price: 220, tag: 'UNISEX' },
  { id: 3, label: 'Headphone Pro', price: 320, tag: 'UNISEX' },
  { id: 4, label: 'Kacamata Hitam', price: 0, tag: 'UNISEX' },
  { id: 5, label: 'Kacamata Bulat', price: 200, tag: 'UNISEX' },
  { id: 6, label: 'Kacamata Cyber', price: 280, tag: 'UNISEX' },
  { id: 7, label: 'Topi Cap', price: 180, tag: 'UNISEX' },
  { id: 8, label: 'Kupluk Beanie', price: 200, tag: 'UNISEX' },
  { id: 9, label: 'Bucket Hat', price: 240, tag: 'UNISEX' },
  { id: 10, label: 'Masker Street', price: 160, tag: 'UNISEX' },
  { id: 11, label: 'Bandana Sport', price: 180, tag: 'UNISEX' },
  { id: 12, label: 'Mahkota Emas', price: 650, tag: 'UNISEX' },
  { id: 13, label: 'Topi Snapback', price: 250, tag: 'COWO' },
  { id: 14, label: 'Pita Besar', price: 180, tag: 'CEWE' },
  { id: 15, label: 'Telinga Kucing', price: 280, tag: 'CEWE' },
  { id: 16, label: 'Bando Kelinci', price: 260, tag: 'CEWE' },
  { id: 17, label: 'Halo Malaikat', price: 500, tag: 'CEWE' },
];

// 14 Faces (6 UNISEX + 4 COWO + 4 CEWE => EXACTLY 10 faces for COWO and 10 faces for CEWE!)
export const AVATAR_FACES: AvatarItemOption[] = [
  { id: 0, label: 'Ceria', price: 0, tag: 'UNISEX' },
  { id: 1, label: 'Bintang', price: 200, tag: 'UNISEX' },
  { id: 2, label: 'Chill', price: 120, tag: 'UNISEX' },
  { id: 3, label: 'Kaget', price: 140, tag: 'UNISEX' },
  { id: 4, label: 'Santai', price: 100, tag: 'UNISEX' },
  { id: 5, label: 'Fokus', price: 140, tag: 'UNISEX' },
  // COWO-only (6..9)
  { id: 6, label: 'Cool Smirk', price: 0, tag: 'COWO' },
  { id: 7, label: 'Garang', price: 150, tag: 'COWO' },
  { id: 8, label: 'Swag', price: 180, tag: 'COWO' },
  { id: 9, label: 'Kalem', price: 150, tag: 'COWO' },
  // CEWE-only (10..13)
  { id: 10, label: 'Manis', price: 0, tag: 'CEWE' },
  { id: 11, label: 'Kedip', price: 120, tag: 'CEWE' },
  { id: 12, label: 'Kawaii :3', price: 160, tag: 'CEWE' },
  { id: 13, label: 'Hati Pink', price: 200, tag: 'CEWE' },
];

export function filterItemsByGender(
  items: AvatarItemOption[],
  gender: AvatarGender
): AvatarItemOption[] {
  const target = gender === 'f' ? 'CEWE' : 'COWO';
  return items.filter((item) => item.tag === target || item.tag === 'UNISEX');
}

export const DEFAULT_BOY_AVATAR: AvatarConfig = {
  gender: 'm',
  skin: 2,
  hair: 1, // Two Block
  hairColor: 0,
  top: 2, // Hoodie Street
  topColor: 1,
  pattern: 0,
  bottom: 1, // Jeans
  bottomColor: 0,
  shoes: 0,
  shoeColor: 0,
  accessory: 0,
  face: 6, // Cool Smirk
};

export const DEFAULT_GIRL_AVATAR: AvatarConfig = {
  gender: 'f',
  skin: 1,
  hair: 10, // Long Hair
  hairColor: 2,
  top: 10, // Cardigan Lucu
  topColor: 4,
  pattern: 0,
  bottom: 11, // Rok Plisket
  bottomColor: 0,
  shoes: 0,
  shoeColor: 0,
  accessory: 14, // Pita Besar
  face: 10, // Manis
};

const STORE_KEY = 'warkursi_avatar_store_v3';
const PREV_STORE_KEY = 'warkursi_avatar_store_v2';
const OWNER_KEY = 'warkursi_owner_unlocked_v1';
export const STARTING_COINS = 1000;
export const WIN_COIN_REWARD = 10;

export function isOwnerUnlimitedCoins(): boolean {
  try {
    return window.localStorage.getItem(OWNER_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOwnerUnlimitedCoins(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(OWNER_KEY, '1');
    } else {
      window.localStorage.removeItem(OWNER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface AvatarStoreData {
  coins: number;
  avatar: AvatarConfig; // active avatar equipped for games
  boyAvatar: AvatarConfig; // separate saved slot for COWO
  girlAvatar: AvatarConfig; // separate saved slot for CEWE
  owned: string[];
  rewardedRooms: string[];
}

function clampIdx(val: number, len: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(len - 1, Math.floor(val)));
}

export function sanitizeAvatar(raw: Partial<AvatarConfig> | null | undefined): AvatarConfig {
  const g: AvatarGender = raw?.gender === 'f' ? 'f' : 'm';
  const base = g === 'f' ? DEFAULT_GIRL_AVATAR : DEFAULT_BOY_AVATAR;
  let hair = clampIdx(raw?.hair ?? base.hair, AVATAR_HAIR_STYLES.length);
  if (g === 'm' && hair >= 10) hair = base.hair;
  if (g === 'f' && hair < 10) hair = base.hair;
  return {
    gender: g,
    skin: clampIdx(raw?.skin ?? base.skin, AVATAR_SKINS.length),
    hair,
    hairColor: clampIdx(raw?.hairColor ?? base.hairColor, AVATAR_HAIR_COLORS.length),
    top: clampIdx(raw?.top ?? base.top, AVATAR_TOPS.length),
    topColor: clampIdx(raw?.topColor ?? base.topColor, AVATAR_OUTFIT_COLORS.length),
    pattern: clampIdx(raw?.pattern ?? base.pattern, AVATAR_PATTERNS.length),
    bottom: clampIdx(raw?.bottom ?? base.bottom, AVATAR_BOTTOMS.length),
    bottomColor: clampIdx(raw?.bottomColor ?? base.bottomColor, AVATAR_BOTTOM_COLORS.length),
    shoes: clampIdx(raw?.shoes ?? base.shoes, AVATAR_SHOES.length),
    shoeColor: clampIdx(raw?.shoeColor ?? base.shoeColor, AVATAR_SHOE_COLORS.length),
    accessory: clampIdx(raw?.accessory ?? base.accessory, AVATAR_ACCESSORIES.length),
    face: clampIdx(raw?.face ?? base.face, AVATAR_FACES.length),
  };
}

const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
function toB36(n: number): string {
  const i = Math.max(0, Math.min(35, Math.floor(n)));
  return B36[i];
}
function fromB36(ch: string): number {
  const idx = B36.indexOf((ch || '0').toLowerCase());
  return idx >= 0 ? idx : 0;
}

/**
 * Compact 15-char base-36 encoding fitting inside Firestore's existing player.accentColor (4..16 chars):
 * "AW" + gender + skin + hair + hairColor + top + topColor + pattern + bottom + bottomColor + shoes + shoeColor + accessory + face
 */
export function encodeAvatarCode(cfg: AvatarConfig): string {
  const s = sanitizeAvatar(cfg);
  return (
    'AW' +
    s.gender +
    toB36(s.skin) +
    toB36(s.hair) +
    toB36(s.hairColor) +
    toB36(s.top) +
    toB36(s.topColor) +
    toB36(s.pattern) +
    toB36(s.bottom) +
    toB36(s.bottomColor) +
    toB36(s.shoes) +
    toB36(s.shoeColor) +
    toB36(s.accessory) +
    toB36(s.face)
  );
}

export function decodeAvatarCode(raw?: string | null, fallbackHex?: string): AvatarConfig {
  // New 15-char AW base-36 format
  if (typeof raw === 'string' && raw.length === 15 && raw.startsWith('AW')) {
    const g: AvatarGender = raw[2] === 'f' ? 'f' : 'm';
    return sanitizeAvatar({
      gender: g,
      skin: fromB36(raw[3]),
      hair: fromB36(raw[4]),
      hairColor: fromB36(raw[5]),
      top: fromB36(raw[6]),
      topColor: fromB36(raw[7]),
      pattern: fromB36(raw[8]),
      bottom: fromB36(raw[9]),
      bottomColor: fromB36(raw[10]),
      shoes: fromB36(raw[11]),
      shoeColor: fromB36(raw[12]),
      accessory: fromB36(raw[13]),
      face: fromB36(raw[14]),
    });
  }

  // Backward compat for legacy 11-char AV format
  if (typeof raw === 'string' && raw.length === 11 && raw.startsWith('AV')) {
    const g: AvatarGender = raw[2] === 'f' ? 'f' : 'm';
    const d = (pos: number) => {
      const n = Number(raw[pos]);
      return Number.isFinite(n) ? n : 0;
    };
    const oldHair = d(4);
    const oldOutfit = d(6);
    const isGirl = g === 'f';
    return sanitizeAvatar({
      gender: g,
      skin: d(3) * 2,
      hair: isGirl ? 10 + (oldHair % 10) : oldHair % 10,
      hairColor: d(5),
      top: oldOutfit === 0 ? 2 : oldOutfit === 1 ? 3 : oldOutfit === 3 ? 8 : oldOutfit === 7 ? 9 : 0,
      topColor: d(7),
      pattern: 0,
      bottom: isGirl && (oldOutfit === 4 || oldOutfit === 5) ? 11 : 1,
      bottomColor: 0,
      shoes: 0,
      shoeColor: d(10),
      accessory: d(8) === 5 ? 3 : d(8) === 1 ? 4 : d(8) === 2 ? 7 : d(8) === 6 ? 5 : 0,
      face: isGirl ? 10 : 6,
    });
  }

  // Deterministic fallback for older rooms that stored plain hex strings in accentColor
  const seed = String(fallbackHex || raw || 'default');
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const isGirl = hash % 2 === 1;
  return sanitizeAvatar({
    gender: isGirl ? 'f' : 'm',
    skin: hash % 5,
    hair: isGirl ? 10 + (hash % 10) : hash % 10,
    hairColor: isGirl ? [0, 2, 4, 8, 11][hash % 5] : hash % 4,
    top: hash % 10,
    topColor: hash % 10,
    pattern: 0,
    bottom: isGirl ? [10, 11, 1, 7][hash % 4] : hash % 10,
    bottomColor: hash % 4,
    shoes: hash % 6,
    shoeColor: hash % 4,
    accessory: 0,
    face: isGirl ? 10 : 6,
  });
}

export function getStoreItemKey(category: StoreItemCategory, id: number): string {
  return `${category}:${id}`;
}

export function loadAvatarStore(): AvatarStoreData {
  const fallback: AvatarStoreData = {
    coins: STARTING_COINS,
    avatar: { ...DEFAULT_BOY_AVATAR },
    boyAvatar: { ...DEFAULT_BOY_AVATAR },
    girlAvatar: { ...DEFAULT_GIRL_AVATAR },
    owned: [],
    rewardedRooms: [],
  };
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AvatarStoreData>;
      const active = sanitizeAvatar(parsed.avatar);
      const boy = parsed.boyAvatar
        ? sanitizeAvatar({ ...parsed.boyAvatar, gender: 'm' })
        : active.gender === 'm'
          ? active
          : { ...DEFAULT_BOY_AVATAR };
      const girl = parsed.girlAvatar
        ? sanitizeAvatar({ ...parsed.girlAvatar, gender: 'f' })
        : active.gender === 'f'
          ? active
          : { ...DEFAULT_GIRL_AVATAR };
      return {
        coins:
          typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
            ? Math.max(0, Math.floor(parsed.coins))
            : STARTING_COINS,
        avatar: active,
        boyAvatar: boy,
        girlAvatar: girl,
        owned: Array.isArray(parsed.owned) ? parsed.owned.filter((x) => typeof x === 'string') : [],
        rewardedRooms: Array.isArray(parsed.rewardedRooms)
          ? parsed.rewardedRooms.filter((x) => typeof x === 'string').slice(-50)
          : [],
      };
    }

    // Carry over coins & rewarded rooms from v2 store seamlessly
    const prevRaw = window.localStorage.getItem(PREV_STORE_KEY);
    if (prevRaw) {
      const prev = JSON.parse(prevRaw) as { coins?: number; rewardedRooms?: string[] };
      return {
        ...fallback,
        coins:
          typeof prev.coins === 'number' && Number.isFinite(prev.coins)
            ? Math.max(0, Math.floor(prev.coins))
            : STARTING_COINS,
        rewardedRooms: Array.isArray(prev.rewardedRooms)
          ? prev.rewardedRooms.filter((x) => typeof x === 'string').slice(-50)
          : [],
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveAvatarStore(data: AvatarStoreData): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

/** Awards exactly 10 coins per match victory (podium rank). Owner already has unlimited coins. */
export function grantMatchCoinReward(roomCode: string, rank: number | null): number {
  if (!roomCode || rank === null || isOwnerUnlimitedCoins()) return 0;
  const store = loadAvatarStore();
  if (store.rewardedRooms.includes(roomCode)) return 0;
  store.coins += WIN_COIN_REWARD;
  store.rewardedRooms = [...store.rewardedRooms.slice(-49), roomCode];
  saveAvatarStore(store);
  return WIN_COIN_REWARD;
}

export function getSavedAvatarCode(): string {
  return encodeAvatarCode(loadAvatarStore().avatar);
}

export function getAvatarOutfitHex(cfg: AvatarConfig): string {
  return AVATAR_OUTFIT_COLORS[clampIdx(cfg.topColor, AVATAR_OUTFIT_COLORS.length)].hex;
}

// ---------------- BUY COIN VIA QRIS (1 COIN = Rp 1) ----------------
export interface CoinPackage {
  coins: number;
  priceRp: number;
  badge?: string;
}

export const COIN_PACKAGES: CoinPackage[] = [
  { coins: 1000, priceRp: 1000 },
  { coins: 2000, priceRp: 2000 },
  { coins: 5000, priceRp: 5000, badge: 'HEMAT' },
  { coins: 10000, priceRp: 10000, badge: 'POPULER' },
  { coins: 25000, priceRp: 25000 },
  { coins: 50000, priceRp: 50000 },
  { coins: 100000, priceRp: 100000, badge: 'SULTAN' },
];

export function formatRupiah(amount: number): string {
  return `Rp ${Math.max(0, Math.floor(amount)).toLocaleString('id-ID')}`;
}

export interface QrisMerchantConfig {
  merchantName: string;
  whatsappNumber: string; // digits only e.g. 62812...
  qrisImageDataUrl: string; // owner-uploaded real QRIS image data URL
}

export interface CoinTopupOrder {
  id: string;
  playerName: string;
  coins: number;
  amountRp: number;
  senderNote: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

const QRIS_CONFIG_KEY = 'warkursi_qris_merchant_v1';
const COIN_ORDERS_KEY = 'warkursi_coin_orders_v1';

export function loadQrisMerchantConfig(): QrisMerchantConfig {
  const fallback: QrisMerchantConfig = {
    merchantName: 'WAR KURSI STORE',
    whatsappNumber: '',
    qrisImageDataUrl: '',
  };
  try {
    const raw = window.localStorage.getItem(QRIS_CONFIG_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<QrisMerchantConfig>;
    return {
      merchantName:
        typeof parsed.merchantName === 'string' && parsed.merchantName.trim()
          ? parsed.merchantName.trim().slice(0, 48)
          : fallback.merchantName,
      whatsappNumber:
        typeof parsed.whatsappNumber === 'string'
          ? parsed.whatsappNumber.replace(/\D/g, '').slice(0, 18)
          : '',
      qrisImageDataUrl:
        typeof parsed.qrisImageDataUrl === 'string' && parsed.qrisImageDataUrl.startsWith('data:image/')
          ? parsed.qrisImageDataUrl
          : '',
    };
  } catch {
    return fallback;
  }
}

export function saveQrisMerchantConfig(cfg: QrisMerchantConfig): void {
  try {
    window.localStorage.setItem(QRIS_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

export function loadCoinTopupOrders(): CoinTopupOrder[] {
  try {
    const raw = window.localStorage.getItem(COIN_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is CoinTopupOrder =>
          x &&
          typeof x.id === 'string' &&
          typeof x.coins === 'number' &&
          typeof x.amountRp === 'number' &&
          (x.status === 'pending' || x.status === 'approved' || x.status === 'rejected')
      )
      .slice(0, 40);
  } catch {
    return [];
  }
}

export function saveCoinTopupOrders(orders: CoinTopupOrder[]): void {
  try {
    window.localStorage.setItem(COIN_ORDERS_KEY, JSON.stringify(orders.slice(0, 40)));
  } catch {
    // ignore storage errors
  }
}

export function createCoinTopupOrder(
  coins: number,
  playerName: string,
  senderNote: string
): CoinTopupOrder {
  const cleanCoins = Math.max(1000, Math.round(coins));
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const order: CoinTopupOrder = {
    id: `WKC-${Date.now().toString(36).toUpperCase().slice(-5)}-${suffix}`,
    playerName: (playerName || 'Pemain').trim().slice(0, 28) || 'Pemain',
    coins: cleanCoins,
    amountRp: cleanCoins, // exact 1 Coin = Rp 1
    senderNote: senderNote.trim().slice(0, 60),
    status: 'pending',
    createdAt: Date.now(),
  };
  const existing = loadCoinTopupOrders();
  saveCoinTopupOrders([order, ...existing]);
  return order;
}

export function resolveCoinTopupOrder(
  orderId: string,
  decision: 'approved' | 'rejected'
): AvatarStoreData | null {
  const orders = loadCoinTopupOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0 || orders[idx].status !== 'pending') return null;

  const updated = orders.map((o) => (o.id === orderId ? { ...o, status: decision } : o));
  saveCoinTopupOrders(updated);

  if (decision === 'approved') {
    const store = loadAvatarStore();
    store.coins += orders[idx].coins;
    saveAvatarStore(store);
    return store;
  }
  return null;
}

