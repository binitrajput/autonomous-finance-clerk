import { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Loader2, QrCode, ShieldCheck, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { formatCurrency } from '../utils/format';

export interface PaymentTarget {
  ledgerId: number;
  invoiceNumber: string;
  vendorName?: string;
  amount: number;
  currency?: string;
  bankName?: string;
  bankAccount?: string;
  ifsc?: string;
  upiId?: string;
}

export interface PaymentSuccessInfo {
  paymentReference: string;
  invoiceNumber: string;
  vendorName?: string;
  amount: number;
  currency?: string;
}

interface PaymentModalProps {
  target: PaymentTarget | null;
  paying: boolean;
  paymentSuccess: PaymentSuccessInfo | null;
  paymentError: string | null;
  razorpayEnabled?: boolean;
  onCancel: () => void;
  onConfirm: (opts?: { paymentRef?: string; method?: 'upi' | 'bank' }) => void;
  onPayRazorpay?: () => void;
}

export function PaymentModal({
  target,
  paying,
  paymentSuccess,
  paymentError,
  razorpayEnabled = false,
  onCancel,
  onConfirm,
  onPayRazorpay,
}: PaymentModalProps) {
  const [payMethod, setPayMethod] = useState<'upi' | 'razorpay' | 'bank'>('bank');
  const [upiInput, setUpiInput] = useState('');
  const [upiAmount, setUpiAmount] = useState('1.00');
  const [utrInput, setUtrInput] = useState('');

  useEffect(() => {
    if (!target) return;
    const isInr = (target.currency || 'USD').toUpperCase() === 'INR';
    setPayMethod(isInr || target.upiId ? 'upi' : razorpayEnabled ? 'razorpay' : 'bank');
    setUpiInput(target.upiId || '');
    setUpiAmount(isInr ? target.amount.toFixed(2) : '1.00');
    setUtrInput('');
  }, [target, razorpayEnabled]);

  if (!target && !paymentSuccess) return null;

  const trimmedUpi = upiInput.trim();
  const parsedUpiAmt = Number(upiAmount);
  const validUpiAmt = Number.isFinite(parsedUpiAmt) && parsedUpiAmt > 0 ? parsedUpiAmt.toFixed(2) : '1.00';
  const upiUri =
    target && trimmedUpi.includes('@')
      ? `upi://pay?pa=${encodeURIComponent(trimmedUpi)}&pn=${encodeURIComponent(
          target.vendorName || 'Vendor'
        )}&am=${validUpiAmt}&cu=INR&tn=${encodeURIComponent(target.invoiceNumber)}`
      : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
        {paymentSuccess ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-[#16A34A]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="payment-modal-title" className="text-sm font-semibold text-[#172033]">
                    Vendor Payment Successful
                  </h2>
                  <p className="text-[11px] text-[#64748B]">
                    Ledger status updated to Paid
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Close payment confirmation"
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Payment Reference</span>
                <span className="font-mono font-semibold text-[#16A34A]">
                  {paymentSuccess.paymentReference}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Invoice Number</span>
                <span className="font-semibold text-[#172033]">{paymentSuccess.invoiceNumber}</span>
              </div>
              {paymentSuccess.vendorName && (
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Paid To</span>
                  <span className="font-medium text-[#172033]">{paymentSuccess.vendorName}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-emerald-200/70 pt-2.5">
                <span className="font-medium text-[#172033]">Amount Paid</span>
                <span className="text-sm font-bold text-[#16A34A]">
                  {formatCurrency(paymentSuccess.amount, paymentSuccess.currency || 'USD')}
                </span>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-lg bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
              >
                Done
              </button>
            </div>
          </>
        ) : (
          target && (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#111827] text-white">
                    <CreditCard className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 id="payment-modal-title" className="text-sm font-semibold text-[#172033]">
                      Authorize Vendor Disbursement
                    </h2>
                    <p className="text-[11px] text-[#64748B]">
                      Simulated ACH / Wire Settlement
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={paying}
                  onClick={onCancel}
                  aria-label="Close payment modal"
                  className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Invoice Number</span>
                  <span className="font-semibold text-[#172033]">{target.invoiceNumber}</span>
                </div>
                {target.vendorName && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Beneficiary</span>
                    <span className="font-medium text-[#172033]">{target.vendorName}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Ledger Entry ID</span>
                  <span className="font-mono text-[#172033]">#{target.ledgerId}</span>
                </div>
                <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5">
                  <span className="font-medium text-[#172033]">Disbursement Amount</span>
                  <span className="text-sm font-bold text-[#172033]">
                    {formatCurrency(target.amount, target.currency || 'USD')}
                  </span>
                </div>
                {(target.bankName || target.bankAccount || target.ifsc) && (
                  <div className="border-t border-[#E2E8F0] pt-2 text-[11px] text-[#475569]">
                    <span className="font-medium text-[#172033]">
                      {target.bankName || 'Verified Bank'}
                    </span>
                    {target.bankAccount && <span className="ml-1.5 font-mono">A/C {target.bankAccount}</span>}
                    {target.ifsc && <span className="ml-1.5 font-mono">· {target.ifsc}</span>}
                  </div>
                )}
              </div>

              {/* Settlement Method Switcher */}
              <div className={`mt-3 grid rounded-lg bg-[#F1F5F9] p-1 text-xs font-medium ${razorpayEnabled ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <button
                  type="button"
                  onClick={() => setPayMethod('upi')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 transition ${
                    payMethod === 'upi'
                      ? 'bg-white text-[#172033] shadow-xs'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>UPI QR</span>
                </button>
                {razorpayEnabled && (
                  <button
                    type="button"
                    onClick={() => setPayMethod('razorpay')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 transition ${
                      payMethod === 'razorpay'
                        ? 'bg-white text-[#172033] shadow-xs'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Razorpay</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPayMethod('bank')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 transition ${
                    payMethod === 'bank'
                      ? 'bg-white text-[#172033] shadow-xs'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>Bank / ACH</span>
                </button>
              </div>

              {payMethod === 'razorpay' ? (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] text-[#172033]">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                  <span>
                    <strong>Razorpay Gateway (Test Mode):</strong> Creates a live order via{' '}
                    <code>/v1/orders</code>, opens Razorpay Checkout, and verifies the{' '}
                    <strong>HMAC-SHA256</strong> signature before atomically marking the ledger{' '}
                    <strong>paid</strong>.
                  </span>
                </div>
              ) : payMethod === 'upi' ? (
                <div className="mt-3 space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                        Vendor UPI ID
                      </label>
                      <input
                        type="text"
                        value={upiInput}
                        onChange={(e) => setUpiInput(e.target.value)}
                        placeholder="e.g. sunculpshukla@okaxis"
                        className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#172033] focus:border-[#111827] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                        INR (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        value={upiAmount}
                        onChange={(e) => setUpiAmount(e.target.value)}
                        className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#172033] focus:border-[#111827] focus:outline-none"
                      />
                    </div>
                  </div>

                  {upiUri ? (
                    <div className="flex flex-col items-center rounded-lg border border-[#E2E8F0] bg-white p-3 text-center">
                      <QRCodeSVG value={upiUri} size={144} level="M" />
                      <p className="mt-2 font-mono text-[11px] font-medium text-[#172033]">
                        {trimmedUpi} · ₹{validUpiAmt}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#64748B]">
                        Scan with GPay / PhonePe / Paytm, then click Mark Paid below.
                      </p>
                    </div>
                  ) : (
                    <p className="text-center text-[11px] text-[#64748B]">
                      Enter a valid UPI ID (containing <code>@</code>) to generate a live QR code.
                    </p>
                  )}

                  <div>
                    <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                      UPI UTR / Ref # (Optional)
                    </label>
                    <input
                      type="text"
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="Paste 12-digit UTR (or leave blank to auto-generate)"
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#172033] placeholder:font-sans placeholder:text-[#94A3B8] focus:border-[#111827] focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#172033]">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                  <span>
                    Demo simulation: marks the ledger entry as <strong>paid</strong> with a
                    generated payment reference. Production connects to Stripe/Modern
                    Treasury/RazorpayX via idempotency keys &amp; webhooks.
                  </span>
                </div>
              )}

              {paymentError && (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]"
                >
                  {paymentError}
                </div>
              )}

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={paying}
                  onClick={onCancel}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#172033] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={paying}
                  onClick={() => {
                    if (payMethod === 'razorpay' && onPayRazorpay) {
                      onPayRazorpay();
                      return;
                    }
                    onConfirm({
                      method: payMethod === 'upi' ? 'upi' : 'bank',
                      paymentRef: payMethod === 'upi' ? utrInput.trim() || undefined : undefined,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
                >
                  {paying ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Processing Payout...
                    </>
                  ) : payMethod === 'razorpay' ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" /> Pay via Razorpay
                    </>
                  ) : payMethod === 'upi' ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid via UPI
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-3.5 w-3.5" /> Confirm &amp; Pay
                    </>
                  )}
                </button>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}
