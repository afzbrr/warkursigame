// Anonymous per-device identifier (non-auth) to enforce 1 HP / perangkat = 1 nama per room
const DEVICE_KEY = 'wkg_device_id';

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_KEY);
    if (existing && existing.length >= 12) return existing;
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(DEVICE_KEY, rand);
    return rand;
  } catch {
    return `dev_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  }
}
