import { CheckCircle2, CreditCard, Loader2, ShieldCheck, X } from 'lucide-react';
import { formatCurrency } from '../utils/format';

export interface PaymentTarget {
  ledgerId: number;
  invoiceNumber: string;
  vendorName?: string;
  amount: number;
  currency?: string;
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
  onCancel: () => void;
  onConfirm: () => void;
}

export function PaymentModal({
  target,
  paying,
  paymentSuccess,
  paymentError,
  onCancel,
  onConfirm,
}: PaymentModalProps) {
  if (!target && !paymentSuccess) return null;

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
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#172033]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                <span>
                  Demo simulation: marks the ledger entry as <strong>paid</strong> with a generated
                  payment reference. Production connects to Stripe/Modern Treasury/RazorpayX via
                  idempotency keys &amp; webhooks.
                </span>
              </div>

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
                  onClick={onConfirm}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
                >
                  {paying ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Processing Payout...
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
