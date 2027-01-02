import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  QrCode,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  COIN_PACKAGES,
  createCoinTopupOrder,
  formatRupiah,
  loadCoinTopupOrders,
  loadQrisMerchantConfig,
  type CoinTopupOrder,
  type QrisMerchantConfig,
} from '../shared/avatar.ts';

function getSavedPlayerName(): string {
  try {
    return window.localStorage.getItem('warkursi_name') || 'Pemain';
  } catch {
    return 'Pemain';
  }
}

/** Deterministic decorative QRIS preview matrix when owner hasn't uploaded a real merchant QRIS image yet. */
function QrisPreviewMatrix() {
  const size = 21;
  const cells = useMemo(() => {
    const out: Array<[number, number]> = [];
    const inFinder = (r: number, c: number) =>
      (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
    const finderOn = (r: number, c: number) => {
      const lr = r >= size - 7 ? r - (size - 7) : r;
      const lc = c >= size - 7 ? c - (size - 7) : c;
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    };
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (inFinder(r, c)) {
          if (finderOn(r, c)) out.push([r, c]);
        } else {
          const hash = (r * 37 + c * 73 + r * c * 11) % 13;
          if (hash < 6) out.push([r, c]);
        }
      }
    }
    return out;
  }, []);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-40 h-40 opacity-35 select-none"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect width={size} height={size} fill="#ffffff" />
      {cells.map(([r, c]) => (
        <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#050814" />
      ))}
    </svg>
  );
}

const EWALLET_BADGES = ['QRIS', 'GoPay', 'DANA', 'OVO', 'ShopeePay', 'BCA', 'BRI', 'Mandiri', 'BNI'];

function formatCountdown(sec: number): string {
  const s = Math.max(0, sec);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function BuyCoinPanel({
  onOrderCreated,
}: {
  onOrderCreated?: (order: CoinTopupOrder) => void;
}) {
  const [selectedCoins, setSelectedCoins] = useState<number>(1000);
  const [customInput, setCustomInput] = useState<string>('');
  const [playerName, setPlayerName] = useState<string>(() => getSavedPlayerName());
  const [senderNote, setSenderNote] = useState<string>('');
  const [merchant, setMerchant] = useState<QrisMerchantConfig>(() => loadQrisMerchantConfig());
  const [orders, setOrders] = useState<CoinTopupOrder[]>(() => loadCoinTopupOrders());

  const [step, setStep] = useState<'select' | 'checkout' | 'submitted'>('select');
  const [activeOrder, setActiveOrder] = useState<CoinTopupOrder | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(15 * 60);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setMerchant(loadQrisMerchantConfig());
    setOrders(loadCoinTopupOrders());
  }, []);

  useEffect(() => {
    if (step !== 'checkout') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [step]);

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2000);
  };

  const parsedCustom = Number(customInput.replace(/\D/g, ''));
  const hasCustom = customInput.trim().length > 0;
  const activeCoins = hasCustom ? parsedCustom : selectedCoins;
  const isValidAmount = Number.isFinite(activeCoins) && activeCoins >= 1000;
  const exactPriceRp = isValidAmount ? Math.round(activeCoins) : 0; // exact 1 Coin = Rp 1

  const handleOpenCheckout = () => {
    if (!isValidAmount) {
      flashToast('Minimal pembelian 1.000 Coin (Rp 1.000).');
      return;
    }
    setMerchant(loadQrisMerchantConfig());
    setSecondsLeft(15 * 60);
    setStep('checkout');
  };

  const handleCopyAmount = async () => {
    try {
      await navigator.clipboard.writeText(String(exactPriceRp));
      flashToast(`Nominal ${formatRupiah(exactPriceRp)} disalin!`);
    } catch {
      flashToast('Gagal menyalin, catat nominal di layar.');
    }
  };

  const handleCreatePendingOrder = () => {
    if (!isValidAmount) return;
    const created = createCoinTopupOrder(exactPriceRp, playerName, senderNote);
    setActiveOrder(created);
    setOrders(loadCoinTopupOrders());
    setSenderNote('');
    setStep('submitted');
    onOrderCreated?.(created);
    flashToast('Pesanan dibuat! Menunggu verifikasi Owner.');
  };

  const buildWaUrl = (order: CoinTopupOrder) => {
    if (!merchant.whatsappNumber) return '';
    const text = [
      `Halo Owner ${merchant.merchantName}, saya mau konfirmasi pembayaran QRIS War Kursi Game:`,
      `• Order ID: ${order.id}`,
      `• Nama: ${order.playerName}`,
      `• Nominal: ${formatRupiah(order.amountRp)} (${order.coins.toLocaleString('id-ID')} Coin)`,
      order.senderNote ? `• Pengirim: ${order.senderNote}` : null,
      'Bukti transfer QRIS saya lampirkan ya. Terima kasih!',
    ]
      .filter(Boolean)
      .join('\n');
    return `https://wa.me/${merchant.whatsappNumber}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="flex-1 overflow-y-auto show-scroll p-3 space-y-3 relative">
      {toast && (
        <div className="sticky top-0 z-20 mx-auto w-fit bg-[#FFD600] text-[#050814] border-2 border-[#050814] rounded-lg px-3 py-1 text-[11px] font-black shadow-[0_3px_0_#050814] text-center">
          {toast}
        </div>
      )}

      {step === 'select' && (
        <>
          {/* Rate Banner */}
          <div className="rounded-xl bg-[#0C2766] border-[2.5px] border-[#050814] shadow-[0_4px_0_#050814] p-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-black text-[#FFD600] tracking-wider uppercase">
                TOP UP COIN ASLI · VIA QRIS
              </div>
              <div className="font-poster text-[17px] text-white leading-tight mt-0.5">
                1.000 COIN = Rp 1.000
              </div>
              <div className="text-[10px] font-bold text-white/75 mt-0.5">
                Harga pas 1:1 (2.000 Coin = Rp 2.000, dst.)
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#FFD600] border-2 border-[#050814] flex items-center justify-center shrink-0">
              <QrCode size={24} className="text-[#050814]" strokeWidth={2.75} />
            </div>
          </div>

          {/* Package Grid */}
          <div>
            <div className="text-[10px] font-black text-white/80 tracking-wider uppercase mb-1.5 px-0.5">
              PILIH PAKET COIN
            </div>
            <div className="grid grid-cols-2 gap-2">
              {COIN_PACKAGES.map((pkg) => {
                const isSelected = !hasCustom && selectedCoins === pkg.coins;
                return (
                  <button
                    key={pkg.coins}
                    type="button"
                    onClick={() => {
                      setCustomInput('');
                      setSelectedCoins(pkg.coins);
                    }}
                    className={`relative flex flex-col items-start gap-0.5 p-2.5 rounded-xl border-[2.5px] cursor-pointer active:scale-95 text-left ${
                      isSelected
                        ? 'bg-[#1746A8] border-[#FFD600] shadow-[0_3px_0_#050814]'
                        : 'bg-[#081C4D] border-[#050814] shadow-[0_3px_0_#050814]'
                    }`}
                  >
                    {pkg.badge && (
                      <span className="absolute -top-2 right-2 text-[8px] font-black px-1.5 py-0.5 rounded bg-[#FFD600] text-[#050814] border border-[#050814]">
                        {pkg.badge}
                      </span>
                    )}
                    <div className="flex items-center gap-1 text-[#FFD600]">
                      <Coins size={14} strokeWidth={3} />
                      <span className="font-mono text-[14px] font-black tabular-nums">
                        {pkg.coins.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="text-[12px] font-extrabold text-white tabular-nums">
                      {formatRupiah(pkg.priceRp)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Nominal */}
          <div className="rounded-xl bg-[#081C4D] border-[2.5px] border-[#050814] p-2.5 space-y-1.5">
            <label className="text-[10px] font-black text-white/80 tracking-wider uppercase block">
              ATAU NOMINAL LAIN (MIN. 1.000)
            </label>
            <input
              type="number"
              min={1000}
              step={1000}
              inputMode="numeric"
              placeholder="Contoh: 15000"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              className="poster-input text-[14px] min-h-[40px]"
            />
            <div className="text-[10px] font-bold text-[#00E676]">
              {hasCustom
                ? isValidAmount
                  ? `Dapat ${exactPriceRp.toLocaleString('id-ID')} Coin = ${formatRupiah(exactPriceRp)}`
                  : 'Minimal 1.000 Coin (Rp 1.000)'
                : `Terpilih: ${selectedCoins.toLocaleString('id-ID')} Coin = ${formatRupiah(selectedCoins)}`}
            </div>
          </div>

          {/* Player Name */}
          <div className="rounded-xl bg-[#081C4D] border-[2.5px] border-[#050814] p-2.5 space-y-1.5">
            <label className="text-[10px] font-black text-white/80 tracking-wider uppercase block">
              NAMA PEMAIN
            </label>
            <input
              type="text"
              maxLength={28}
              placeholder="Nama akun game kamu..."
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="poster-input text-[14px] min-h-[40px]"
            />
          </div>

          {/* Pay CTA */}
          <button
            type="button"
            disabled={!isValidAmount}
            onClick={handleOpenCheckout}
            className={`btn-chunky w-full min-h-[46px] rounded-xl text-[14px] ${
              isValidAmount ? 'btn-chunky-green' : 'btn-chunky-dark opacity-60'
            }`}
          >
            <QrCode size={18} strokeWidth={3} />
            <span className="tabular-nums">
              {isValidAmount ? `BAYAR QRIS · ${formatRupiah(exactPriceRp)}` : 'MASUKKAN NOMINAL VALID'}
            </span>
          </button>

          {/* Riwayat Top Up */}
          <div className="rounded-xl bg-[#041030] border-2 border-[#050814] p-2.5 space-y-2">
            <div className="text-[10px] font-black text-[#FFD600] tracking-wider uppercase">
              RIWAYAT TOP UP ({orders.length})
            </div>
            {orders.length === 0 ? (
              <div className="text-[11px] font-semibold text-white/55 text-center py-2">
                Belum ada pesanan top up coin.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[160px] overflow-y-auto show-scroll">
                {orders.map((o) => {
                  const statusColor =
                    o.status === 'approved'
                      ? 'bg-[#00A844] text-white'
                      : o.status === 'rejected'
                        ? 'bg-[#E60012] text-white'
                        : 'bg-[#FFD600] text-[#050814]';
                  const statusLabel =
                    o.status === 'approved'
                      ? 'DISETUJUI'
                      : o.status === 'rejected'
                        ? 'DITOLAK'
                        : 'MENUNGGU';
                  const waLink = o.status === 'pending' ? buildWaUrl(o) : '';
                  return (
                    <div
                      key={o.id}
                      className="rounded-lg bg-[#081C4D] border-2 border-[#050814] px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-extrabold text-white truncate">
                          {o.id} · {o.coins.toLocaleString('id-ID')} Coin
                        </div>
                        <div className="text-[10px] font-bold text-white/70 truncate">
                          {formatRupiah(o.amountRp)} · {o.playerName}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`text-[8.5px] font-black px-1.5 py-0.5 rounded border border-[#050814] ${statusColor}`}
                        >
                          {statusLabel}
                        </span>
                        {waLink && (
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[9px] font-extrabold text-[#00E676] underline"
                          >
                            Kirim Bukti <ExternalLink size={9} />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {step === 'checkout' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep('select')}
              className="btn-chunky btn-chunky-dark min-h-[32px] px-3 rounded-lg text-[11px]"
            >
              ← GANTI PAKET
            </button>
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#E60012] border-2 border-[#050814] px-2 py-1 text-[11px] font-mono font-black text-white">
              <Clock size={12} strokeWidth={3} />
              {formatCountdown(secondsLeft)}
            </div>
          </div>

          {/* Exact Amount Card */}
          <div className="rounded-xl bg-[#0C2766] border-[2.5px] border-[#050814] p-3 text-center">
            <div className="text-[10px] font-black text-white/75 uppercase">
              TOTAL BAYAR PAS ({exactPriceRp.toLocaleString('id-ID')} COIN)
            </div>
            <div className="font-poster text-[26px] text-[#FFD600] leading-tight mt-0.5 tabular-nums">
              {formatRupiah(exactPriceRp)}
            </div>
            <button
              type="button"
              onClick={handleCopyAmount}
              className="btn-chunky btn-chunky-yellow min-h-[30px] px-3 rounded-lg text-[10px] mt-2 mx-auto"
            >
              <Copy size={11} strokeWidth={3} />
              SALIN NOMINAL
            </button>
          </div>

          {/* QRIS Card */}
          <div className="rounded-xl bg-white border-[3px] border-[#050814] shadow-[0_5px_0_#050814] p-3 flex flex-col items-center gap-2 text-[#050814]">
            <div className="w-full flex items-center justify-between border-b-2 border-[#050814]/15 pb-1.5">
              <span className="font-black text-[15px] tracking-tight text-[#E60012]">QRIS</span>
              <span className="text-[10px] font-extrabold text-[#050814]/70 truncate max-w-[190px]">
                {merchant.merchantName}
              </span>
            </div>

            {merchant.qrisImageDataUrl ? (
              <img
                src={merchant.qrisImageDataUrl}
                alt={`QRIS ${merchant.merchantName}`}
                className="w-56 max-h-64 object-contain rounded-lg border-2 border-[#050814]"
              />
            ) : (
              <div className="relative flex flex-col items-center justify-center py-2">
                <QrisPreviewMatrix />
                <div className="absolute inset-0 flex items-center justify-center p-2">
                  <div className="bg-[#FFD600] text-[#050814] border-2 border-[#050814] rounded-lg px-2.5 py-1.5 text-[10px] font-black text-center leading-snug shadow-[0_3px_0_#050814]">
                    <ShieldAlert size={14} className="mx-auto mb-0.5" strokeWidth={3} />
                    PREVIEW — Upload QRIS asli di Panel Owner agar bisa discan
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-1 pt-1">
              {EWALLET_BADGES.map((name) => (
                <span
                  key={name}
                  className="text-[8.5px] font-black px-1.5 py-0.5 rounded bg-[#eef2ff] border border-[#050814]/25 text-[#050814]"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>

          {/* Sender note */}
          <div className="rounded-xl bg-[#081C4D] border-[2.5px] border-[#050814] p-2.5 space-y-1.5">
            <label className="text-[10px] font-black text-white/80 tracking-wider uppercase block">
              CATATAN PENGIRIM (OPSIONAL)
            </label>
            <input
              type="text"
              maxLength={60}
              placeholder="Contoh: DANA a.n. Budi / Ref 1234"
              value={senderNote}
              onChange={(e) => setSenderNote(e.target.value)}
              className="poster-input text-[13px] min-h-[38px]"
            />
          </div>

          {/* Honest Pending Notice */}
          <div className="rounded-xl bg-[#041030] border-2 border-[#FFD600]/60 px-3 py-2 text-[10.5px] font-bold text-white/85 leading-snug">
            Coin tidak masuk otomatis. Setelah scan & bayar, tekan tombol di bawah untuk membuat pesanan lalu kirim bukti transfer ke Owner untuk diverifikasi.
          </div>

          <button
            type="button"
            onClick={handleCreatePendingOrder}
            className="btn-chunky btn-chunky-yellow w-full min-h-[46px] rounded-xl text-[13px]"
          >
            <CheckCircle2 size={17} strokeWidth={3} />
            BUAT PESANAN (MENUNGGU VERIFIKASI)
          </button>
        </div>
      )}

      {step === 'submitted' && activeOrder && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#0C2766] border-[3px] border-[#050814] shadow-[0_5px_0_#050814] p-4 text-center space-y-2">
            <Clock size={34} className="mx-auto text-[#FFD600]" strokeWidth={2.75} />
            <div className="font-poster text-[18px] text-[#FFD600] leading-tight">
              PESANAN MENUNGGU VERIFIKASI
            </div>
            <div className="font-mono text-[13px] font-black text-white bg-[#041030] border-2 border-[#050814] rounded-lg px-3 py-1.5 inline-block">
              {activeOrder.id}
            </div>
            <div className="text-[12px] font-bold text-white/90">
              {activeOrder.coins.toLocaleString('id-ID')} Coin · {formatRupiah(activeOrder.amountRp)}
            </div>
            <div className="text-[10.5px] font-semibold text-white/75 leading-snug">
              Coin akan bertambah setelah Owner mengecek bukti transfer QRIS dan menyetujui pesanan ini di Panel Owner.
            </div>
          </div>

          {merchant.whatsappNumber ? (
            <a
              href={buildWaUrl(activeOrder)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-chunky btn-chunky-green w-full min-h-[46px] rounded-xl text-[13px] no-underline flex items-center justify-center gap-2"
            >
              <ExternalLink size={16} strokeWidth={3} />
              KIRIM BUKTI KE WHATSAPP OWNER
            </a>
          ) : (
            <div className="rounded-xl bg-[#041030] border-2 border-[#E60012] px-3 py-2.5 text-[11px] font-bold text-white/90 flex items-start gap-2">
              <XCircle size={16} className="text-[#FF6B6B] shrink-0 mt-0.5" strokeWidth={2.75} />
              <span>
                Nomor WhatsApp Owner belum diatur. Owner dapat mengaturnya di{' '}
                <strong className="text-[#FFD600]">Panel Owner → QRIS & Top Up</strong>.
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setStep('select')}
            className="btn-chunky btn-chunky-blue w-full min-h-[42px] rounded-xl text-[13px]"
          >
            KEMBALI KE DAFTAR PAKET
          </button>
        </div>
      )}
    </div>
  );
}
