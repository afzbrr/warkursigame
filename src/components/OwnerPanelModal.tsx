import { useEffect, useState } from 'react';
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
import { apiUrl, safeJson } from '../utils/api.ts';

export function OwnerPanelModal({
  open,
  onClose,
  onActionFeedback,
}: {
  open: boolean;
  onClose: () => void;
  onActionFeedback?: (msg: string) => void;
}) {
  const [token, setToken] = useState<string>('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dashboard, setDashboard] = useState<OwnerDashboardData | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fetchStatus = async () => {
    setCheckingStatus(true);
    setAuthError(null);
    try {
      const res = await fetch(apiUrl('/api/owner/status'));
      const data = await safeJson<{ needsSetup?: boolean }>(res, 'Gagal mengecek status owner.');
      setNeedsSetup(Boolean(data.needsSetup));
    } catch (err) {
      setAuthError((err as Error).message || 'Gagal mengecek status owner.');
    } finally {
      setCheckingStatus(false);
    }
  };

  const fetchDashboard = async (activeToken: string) => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/owner/dashboard'), {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.status === 401) {
        setToken('');
        setDashboard(null);
        return;
      }
      const data = await safeJson<OwnerDashboardData>(res, 'Gagal memuat data panel owner.');
      setDashboard(data);
    } catch (err) {
      setStatusMsg((err as Error).message || 'Gagal memuat data panel owner.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setStatusMsg(null);
    if (token) {
      fetchDashboard(token);
    } else {
      fetchStatus();
    }
  }, [open, token]);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoading(true);
    try {
      const endpoint = needsSetup ? '/api/owner/setup' : '/api/owner/login';
      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await safeJson<{ token?: string; error?: string }>(res, 'Gagal masuk panel owner.');
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Sandi owner salah!');
      }
      setToken(data.token);
      setPassword('');
      setNeedsSetup(false);
      await fetchDashboard(data.token);
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const runOwnerAction = async (path: string, body?: Record<string, unknown>) => {
    if (!token) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch(apiUrl(path), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body || {}),
      });
      const data = await safeJson<{ message?: string; error?: string }>(res, 'Aksi gagal dijalankan.');
      if (res.status === 401) {
        setToken('');
        setDashboard(null);
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || 'Aksi gagal dijalankan.');
      }
      const msg = data.message || 'Berhasil!';
      setStatusMsg(msg);
      onActionFeedback?.(msg);
      await fetchDashboard(token);
    } catch (err) {
      setStatusMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await fetch(apiUrl('/api/owner/logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken('');
    setDashboard(null);
    setPassword('');
    setStatusMsg(null);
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

        {!token ? (
          <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
            {checkingStatus ? (
              <p className="text-center text-[13px] font-bold text-[#FFD600] py-4">
                Memeriksa status owner...
              </p>
            ) : (
              <>
                <p className="text-[13px] font-semibold text-white/90 leading-snug">
                  {needsSetup
                    ? 'Sandi owner belum diatur di server. Masukkan sandi owner pertamamu untuk mengaktifkan Panel Owner.'
                    : 'Masukkan sandi owner untuk reset room, pemenang, dan urutan link.'}
                </p>
                <input
                  type="password"
                  className="poster-input"
                  placeholder={needsSetup ? 'Buat sandi owner...' : 'Sandi owner...'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="off"
                />
                {authError && (
                  <div className="px-3 py-2 rounded-xl bg-[#E60012] border-2 border-[#050814] text-center text-[13px] font-bold text-white">
                    {authError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-chunky btn-chunky-yellow w-full min-h-[48px] text-[16px]"
                >
                  {loading
                    ? 'MEMPROSES...'
                    : needsSetup
                      ? 'SIMPAN SANDI OWNER'
                      : 'MASUK OWNER'}
                </button>
              </>
            )}
          </form>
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
                  onClick={() => fetchDashboard(token)}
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
