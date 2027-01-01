import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  X,
  Shield,
  RotateCcw,
  Trash2,
  Trophy,
  Link2,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import type { OwnerDashboardData } from '../shared/types.ts';
import { auth, googleProvider, OWNER_EMAIL } from '../firebase.ts';
import {
  fetchOwnerDashboardFromFirestore,
  ownerDeleteRoom,
  ownerResetAllRooms,
  ownerResetLinks,
  ownerResetWinners,
} from '../services/firestoreGame.ts';

function formatFriendlyError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('popup-closed-by-user')) return 'Login dibatalkan.';
  if (msg.includes('popup-blocked')) return 'Popup login diblokir browser. Izinkan popup lalu coba lagi.';
  if (msg.includes('permission-denied')) return 'Akses ditolak. Pastikan login memakai akun Google Owner.';
  if (msg.startsWith('{')) return fallback;
  return msg || fallback;
}

export function OwnerPanelModal({
  open,
  onClose,
  onActionFeedback,
}: {
  open: boolean;
  onClose: () => void;
  onActionFeedback?: (msg: string) => void;
}) {
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dashboard, setDashboard] = useState<OwnerDashboardData | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const isVerifiedOwner = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchOwnerDashboardFromFirestore();
      setDashboard(data);
    } catch (err) {
      setStatusMsg(formatFriendlyError(err, 'Gagal memuat data panel owner.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setStatusMsg(null);
    setAuthError(null);
    if (isVerifiedOwner) {
      fetchDashboard();
    } else {
      setDashboard(null);
    }
  }, [open, isVerifiedOwner, fetchDashboard]);

  if (!open) return null;

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = cred.user.email?.toLowerCase() || '';
      if (email !== OWNER_EMAIL.toLowerCase()) {
        await signOut(auth);
        setAuthError(`Akun ${cred.user.email || 'ini'} bukan akun Owner.`);
      }
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Gagal masuk dengan Google.'));
    } finally {
      setLoading(false);
    }
  };

  const runOwnerAction = async (path: string, body?: Record<string, unknown>) => {
    if (!isVerifiedOwner) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      let msg = 'Berhasil!';
      if (path === '/api/owner/reset-links') {
        await ownerResetLinks();
        msg = 'Urutan link di-reset ke warkursigame01.';
      } else if (path === '/api/owner/reset-winners') {
        await ownerResetWinners();
        msg = 'Riwayat pemenang berhasil dikosongkan.';
      } else if (path === '/api/owner/reset-room') {
        const code = typeof body?.code === 'string' ? body.code : '';
        if (code) {
          await ownerDeleteRoom(code);
          msg = `Room ${code} berhasil dihapus.`;
        } else {
          const count = await ownerResetAllRooms();
          msg = `${count} room berhasil dihapus.`;
        }
      }
      setStatusMsg(msg);
      onActionFeedback?.(msg);
      await fetchDashboard();
    } catch (err) {
      setStatusMsg(formatFriendlyError(err, 'Aksi gagal dijalankan.'));
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth).catch(() => {});
    setDashboard(null);
    setStatusMsg(null);
    setAuthError(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#030B20]/85 flex items-center justify-center p-4">
      <div className="w-full max-w-[390px] max-h-[88dvh] overflow-y-auto show-scroll poster-panel p-4 relative">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="sticker-tag bg-[#FFD600] text-[#050814] px-2.5 py-1 rounded-lg text-[12px] -rotate-2">
              <Shield size={14} strokeWidth={3} />
              PANEL OWNER
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-chunky btn-chunky-red min-w-[38px] min-h-[38px] px-0 rounded-xl"
            aria-label="Tutup Panel Owner"
          >
            <X size={18} strokeWidth={3} />
          </button>
        </div>

        {!isVerifiedOwner ? (
          <div className="flex flex-col gap-3">
            {!authReady ? (
              <p className="text-center text-[13px] font-bold text-[#FFD600] py-4">
                Memeriksa akun owner...
              </p>
            ) : (
              <>
                <p className="text-[13px] font-semibold text-white/90 leading-snug">
                  Masuk pakai akun Google Owner untuk menghapus room, reset pemenang, dan reset urutan link.
                </p>
                <p className="text-[11px] font-semibold text-white/65 leading-snug">
                  Semua daftar room tersimpan aman di database dan tidak akan hilang saat update/deploy kecuali dihapus Owner.
                </p>
                {user && !isVerifiedOwner && (
                  <div className="px-3 py-2 rounded-xl bg-[#E60012] border-2 border-[#050814] text-center text-[12px] font-bold text-white">
                    Akun {user.email || 'aktif'} bukan akun Owner.
                  </div>
                )}
                {authError && (
                  <div className="px-3 py-2 rounded-xl bg-[#E60012] border-2 border-[#050814] text-center text-[13px] font-bold text-white">
                    {authError}
                  </div>
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleLogin}
                  className="btn-chunky btn-chunky-yellow w-full min-h-[48px] text-[15px]"
                >
                  {loading ? 'MEMPROSES...' : 'MASUK DENGAN GOOGLE'}
                </button>
                {user && !isVerifiedOwner && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-chunky btn-chunky-dark w-full min-h-[40px] text-[12px]"
                  >
                    GANTI AKUN GOOGLE
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {statusMsg && (
              <div className="px-3 py-2 rounded-xl bg-[#00A844] border-2 border-[#050814] text-center text-[13px] font-extrabold text-white">
                {statusMsg}
              </div>
            )}

            {/* Next Sequential Link */}
            <div className="rounded-xl bg-[#071A47] border-2 border-[#050814] p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FFD600] uppercase">
                  <Link2 size={13} strokeWidth={2.5} />
                  Urutan Link Berikutnya
                </div>
                <div className="font-mono text-[15px] font-extrabold text-white truncate mt-0.5">
                  /{dashboard?.nextLinkPreview || 'warkursigame01'}
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => runOwnerAction('/api/owner/reset-links')}
                className="btn-chunky btn-chunky-blue px-3 min-h-[40px] text-[12px] shrink-0"
              >
                <RotateCcw size={13} strokeWidth={3} />
                RESET
              </button>
            </div>

            {/* Bulk Reset Controls */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => runOwnerAction('/api/owner/reset-room')}
                className="btn-chunky btn-chunky-red min-h-[46px] text-[12px] px-2 leading-tight"
              >
                <Trash2 size={14} strokeWidth={3} />
                RESET ROOM
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => runOwnerAction('/api/owner/reset-winners')}
                className="btn-chunky btn-chunky-yellow min-h-[46px] text-[12px] px-2 leading-tight"
              >
                <Trophy size={14} strokeWidth={3} />
                RESET PEMENANG
              </button>
            </div>

            {/* Active Rooms List */}
            <div className="rounded-xl bg-[#071A47] border-2 border-[#050814] p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-bold text-[#FFD600] uppercase">
                  Room Aktif ({dashboard?.rooms.length ?? 0})
                </span>
                <button
                  type="button"
                  onClick={() => fetchDashboard()}
                  className="text-[11px] font-bold text-white/80 hover:text-white inline-flex items-center gap-1 bg-transparent border-0 cursor-pointer"
                >
                  <RefreshCw size={12} /> Muat Ulang
                </button>
              </div>
              {!dashboard || dashboard.rooms.length === 0 ? (
                <p className="text-[12px] text-white/60 text-center py-2">
                  Belum ada room aktif.
                </p>
              ) : (
                <div className="flex flex-col gap-2 max-h-[150px] overflow-y-auto show-scroll">
                  {dashboard.rooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between gap-2 bg-[#0B235C] border-2 border-[#050814] rounded-lg px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[12px] font-extrabold text-white truncate">
                          {r.code}
                        </div>
                        <div className="text-[10px] font-semibold text-white/75 truncate">
                          Host: {r.hostName} · {r.playerCount} pemain · {r.phase}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => runOwnerAction('/api/owner/reset-room', { code: r.code })}
                        className="btn-chunky btn-chunky-red px-2 min-h-[34px] text-[10px] shrink-0"
                      >
                        HAPUS
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Winner History */}
            <div className="rounded-xl bg-[#071A47] border-2 border-[#050814] p-3">
              <div className="text-[12px] font-bold text-[#FFD600] uppercase mb-2">
                Riwayat Pemenang ({dashboard?.winnerHistory.length ?? 0})
              </div>
              {!dashboard || dashboard.winnerHistory.length === 0 ? (
                <p className="text-[12px] text-white/60 text-center py-2">
                  Belum ada riwayat pemenang.
                </p>
              ) : (
                <div className="flex flex-col gap-2 max-h-[140px] overflow-y-auto show-scroll">
                  {dashboard.winnerHistory.map((h) => (
                    <div
                      key={h.id}
                      className="bg-[#0B235C] border-2 border-[#050814] rounded-lg px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="font-mono font-bold text-[#FFD600]">{h.roomCode}</div>
                      <div className="text-white/90 mt-0.5 leading-snug">
                        {h.winners.map((w) => `#${w.rank} ${w.name}`).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="btn-chunky btn-chunky-dark w-full min-h-[42px] text-[13px]"
            >
              <LogOut size={15} strokeWidth={2.5} />
              KELUAR OWNER
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
