import { useState } from 'react';
import { Check, CheckCircle2, Coffee, Copy, Info, QrCode, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/common/CommonUi';
import { RexifyLogoMark } from '@/components/neural/NeuralLogo';
import { NEURAL_CONFIG } from '@/config/neuralConfig';
import { useAppStore } from '@/stores/useAppStore';

const PRESET_AMOUNTS = [50, 100, 250, 500];

export function DonatePage() {
  const pushToast = useAppStore((s) => s.pushToast);
  const [selectedAmount, setSelectedAmount] = useState<number | 'custom'>(100);
  const [customAmount, setCustomAmount] = useState('150');
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState(false);

  const displayAmount =
    selectedAmount === 'custom' ? Math.max(0, Number(customAmount) || 0) : selectedAmount;

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(NEURAL_CONFIG.donationUpiId);
      setCopied(true);
      pushToast('success', `Copied UPI ID: ${NEURAL_CONFIG.donationUpiId}`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast('info', `UPI ID: ${NEURAL_CONFIG.donationUpiId}`);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-6">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
          <Coffee className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Buy Me a Coffee
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[var(--text-muted)]">
          Enjoying STUDYFORGE? Buying a coffee helps keep the app improving with thoughtful features
          and reliable study tools.
        </p>
        <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-1 text-xs font-medium text-[var(--accent-text)]">
          <RexifyLogoMark size={16} />
          Fuel {NEURAL_CONFIG.companyName}&apos;s next study update
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-12">
        {/* Left: Original Unmodified Payment QR Code */}
        <Card className="flex flex-col items-center justify-center p-6 text-center md:col-span-6">
          <div className="text-xs font-semibold tracking-wide text-[var(--accent-text)] uppercase">
            Scan to Buy Me a Coffee
          </div>

          <div className="mt-4 flex w-full justify-center">
            {NEURAL_CONFIG.donationQrPath ? (
              <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white p-2 shadow-sm">
                <img
                  src={NEURAL_CONFIG.donationQrPath}
                  alt={`UPI QR code for ${NEURAL_CONFIG.donationRecipient}`}
                  className="block h-auto w-full max-w-[290px] rounded-xl object-contain"
                />
              </div>
            ) : (
              <div className="flex aspect-square w-full max-w-[240px] flex-col items-center justify-center space-y-2.5 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                  <QrCode className="h-6 w-6" />
                </div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  QR Code Unavailable
                </div>
              </div>
            )}
          </div>

          {NEURAL_CONFIG.donationQrPath && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-mono text-xs text-[var(--text-primary)]">
                {NEURAL_CONFIG.donationUpiId}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyUpi()}
                className="sf-btn-secondary inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-text)]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy UPI ID'}
              </button>
            </div>
          )}

          <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
            Scan with any UPI app · Recipient: {NEURAL_CONFIG.donationRecipient}
          </p>
        </Card>

        {/* Right: Friendly Coffee Amount Picker & Steps */}
        <Card className="flex flex-col justify-between space-y-5 p-6 md:col-span-6">
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Pick Your Coffee Size
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Choose a suggested amount or enter your own when paying via UPI.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {PRESET_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setSelectedAmount(amt);
                    setAcknowledged(false);
                  }}
                  className={`sf-press min-h-[46px] rounded-xl border py-2.5 text-sm font-semibold tabular-nums transition ${
                    selectedAmount === amt
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>

            <div>
              <button
                type="button"
                onClick={() => {
                  setSelectedAmount('custom');
                  setAcknowledged(false);
                }}
                className={`mb-2 min-h-[42px] w-full rounded-xl border py-2 text-xs font-semibold transition ${
                  selectedAmount === 'custom'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                Custom Amount
              </button>
              {selectedAmount === 'custom' && (
                <input
                  type="number"
                  min={1}
                  value={customAmount}
                  onChange={(e) => {
                    setCustomAmount(e.target.value);
                    setAcknowledged(false);
                  }}
                  placeholder="Enter custom amount"
                  className="neural-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm tabular-nums"
                />
              )}
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Info className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> How to Buy Me a
                Coffee
              </div>
              <ol className="list-inside list-decimal space-y-1 text-[11.5px] text-[var(--text-muted)]">
                <li>Open any UPI app (GPay, PhonePe, Paytm, BHIM, FamPay, etc.).</li>
                <li>Scan the QR code (or copy UPI ID: {NEURAL_CONFIG.donationUpiId}).</li>
                <li>Enter your chosen amount (suggested: ₹{displayAmount}) and complete payment.</li>
              </ol>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setAcknowledged(true)}
              className="sf-btn-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm"
            >
              <Coffee className="h-4 w-4" />
              {acknowledged ? 'Thanks for the Coffee!' : `Buy Me a Coffee · ₹${displayAmount}`}
            </button>

            {acknowledged && (
              <div className="sf-modal-in flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] p-3 text-xs text-[var(--text-primary)]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                <span>
                  Thank you so much for treating {NEURAL_CONFIG.companyName} to a coffee! Payments
                  happen directly in your UPI app — this app does not process or store transactions.
                </span>
              </div>
            )}

            <p className="flex items-center justify-center gap-1 text-[11px] text-[var(--text-faint)]">
              <ShieldCheck className="h-3.5 w-3.5" /> Original unmodified QR · No payment data
              stored in app
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
