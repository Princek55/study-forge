import { useState } from 'react';
import { Check, CheckCircle2, Copy, Heart, Info, QrCode, ShieldCheck } from 'lucide-react';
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
    <div className="animate-neural-fade-up mx-auto max-w-4xl space-y-6 pb-6">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#7657D9]/25 to-[#7397E8]/20 text-[#8E72F5]">
          <Heart className="h-7 w-7 fill-[#8E72F5]" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Support Our Work ❤️
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[var(--text-muted)]">
          Your support helps us continue exploring technology, developing innovative applications
          and creating better digital experiences.
        </p>
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#7397E8]">
          <RexifyLogoMark size={16} />
          Support {NEURAL_CONFIG.companyName} in building innovative AI-powered learning experiences.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-12">
        {/* Left: Actual Undistorted Donation QR Code */}
        <Card className="flex flex-col items-center justify-center p-6 text-center md:col-span-6">
          <div className="text-xs font-semibold tracking-wide text-[var(--text-primary)] uppercase">
            Scan to Donate
          </div>

          <div className="mt-4 flex w-full justify-center">
            {NEURAL_CONFIG.donationQrPath ? (
              <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#0b1020] shadow-xl">
                <img
                  src={NEURAL_CONFIG.donationQrPath}
                  alt={`Donation UPI QR code for ${NEURAL_CONFIG.donationRecipient}`}
                  className="block h-auto w-full max-w-[300px] object-contain"
                />
              </div>
            ) : (
              <div className="flex aspect-square w-full max-w-[240px] flex-col items-center justify-center space-y-2.5 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#7657D9]/15 text-[#8E72F5]">
                  <QrCode className="h-6 w-6" />
                </div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Donation QR Placeholder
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
                className="inline-flex items-center gap-1.5 rounded-full border border-[#7657D9]/40 bg-[#7657D9]/15 px-3 py-1.5 text-xs font-medium text-[#8E72F5] transition hover:bg-[#7657D9]/25"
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

        {/* Right: Amount Selection & Instructions */}
        <Card className="flex flex-col justify-between space-y-5 p-6 md:col-span-6">
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Choose a Suggested Amount
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Optional reference amount when sending via UPI.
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
                  className={`rounded-xl border py-2.5 text-sm font-semibold tabular-nums transition ${
                    selectedAmount === amt
                      ? 'border-[#7657D9] bg-[#7657D9]/18 text-[#8E72F5]'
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
                className={`mb-2 w-full rounded-xl border py-2 text-xs font-medium transition ${
                  selectedAmount === 'custom'
                    ? 'border-[#7657D9] bg-[#7657D9]/15 text-[#8E72F5]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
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
                  className="neural-input w-full rounded-xl px-3.5 py-2 text-sm tabular-nums"
                />
              )}
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
                <Info className="h-3.5 w-3.5 text-[#7397E8]" /> How to Donate
              </div>
              <ol className="list-inside list-decimal space-y-1">
                <li>Open any UPI app on your phone (GPay, PhonePe, Paytm, BHIM, FamPay, etc.).</li>
                <li>Scan the QR code on the left (or copy UPI ID: {NEURAL_CONFIG.donationUpiId}).</li>
                <li>Enter your chosen amount (suggested: ₹{displayAmount}) and complete payment in your app.</li>
              </ol>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setAcknowledged(true)}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-5 py-2.5 text-xs font-semibold text-white transition hover:brightness-110"
            >
              <Heart className="h-3.5 w-3.5 fill-pink-200 text-pink-100" />
              {acknowledged ? 'Thank You!' : `I'd Like to Support with ₹${displayAmount}`}
            </button>

            {acknowledged && (
              <div className="flex items-start gap-2 rounded-xl border border-[#7397E8]/30 bg-[#7397E8]/10 p-3 text-[11px] text-[var(--text-secondary)]">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7397E8]" />
                <span>
                  Thank you so much for supporting {NEURAL_CONFIG.companyName}! Payments happen
                  directly inside your UPI app — this app does not process or verify transactions.
                </span>
              </div>
            )}

            <p className="flex items-center justify-center gap-1 text-[10.5px] text-[var(--text-faint)]">
              <ShieldCheck className="h-3 w-3" /> Original unmodified QR · No payment data stored in app
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
