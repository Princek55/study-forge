import type { AiOrbState } from '@/stores/useUiPreferences';

interface NeuralOrbProps {
  state: AiOrbState;
  size?: number;
  className?: string;
  showLabel?: boolean;
}

const STATE_META: Record<
  AiOrbState,
  { label: string; ringColor: string; glowColor: string; fast: boolean; showBars: boolean }
> = {
  idle: {
    label: 'Ready',
    ringColor: 'rgba(118, 87, 217, 0.35)',
    glowColor: 'rgba(115, 151, 232, 0.22)',
    fast: false,
    showBars: false,
  },
  listening: {
    label: 'Listening...',
    ringColor: 'rgba(115, 151, 232, 0.65)',
    glowColor: 'rgba(115, 151, 232, 0.42)',
    fast: true,
    showBars: true,
  },
  processing: {
    label: 'Processing...',
    ringColor: 'rgba(118, 87, 217, 0.72)',
    glowColor: 'rgba(118, 87, 217, 0.42)',
    fast: true,
    showBars: false,
  },
  thinking: {
    label: 'Thinking...',
    ringColor: 'rgba(142, 114, 245, 0.78)',
    glowColor: 'rgba(118, 87, 217, 0.48)',
    fast: true,
    showBars: false,
  },
  responding: {
    label: 'Responding...',
    ringColor: 'rgba(115, 151, 232, 0.7)',
    glowColor: 'rgba(118, 87, 217, 0.4)',
    fast: true,
    showBars: true,
  },
  speaking: {
    label: 'Speaking...',
    ringColor: 'rgba(115, 151, 232, 0.8)',
    glowColor: 'rgba(115, 151, 232, 0.48)',
    fast: true,
    showBars: true,
  },
  error: {
    label: 'Attention needed',
    ringColor: 'rgba(244, 63, 94, 0.6)',
    glowColor: 'rgba(244, 63, 94, 0.28)',
    fast: false,
    showBars: false,
  },
};

export function NeuralOrb({
  state,
  size = 160,
  className = '',
  showLabel = false,
}: NeuralOrbProps) {
  const meta = STATE_META[state];
  const isError = state === 'error';
  const isActive = state !== 'idle';

  return (
    <div className={`relative inline-flex flex-col items-center justify-center ${className}`}>
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {/* Outer soft ambient glow */}
        <div
          className={`pointer-events-none absolute inset-[-14%] rounded-full blur-2xl transition-all duration-500 ${
            isActive ? 'animate-neural-orb-pulse' : 'opacity-65'
          }`}
          style={{
            background: isError
              ? 'radial-gradient(circle, rgba(244,63,94,0.34), transparent 68%)'
              : `radial-gradient(circle, ${meta.glowColor}, rgba(118,87,217,0.12) 48%, transparent 72%)`,
          }}
        />

        {/* Ripple rings for active voice/thinking states */}
        {isActive && !isError && (
          <>
            <span
              className="pointer-events-none absolute inset-0 rounded-full border"
              style={{
                borderColor: meta.ringColor,
                animation: 'neural-orb-ripple 2.1s ease-out infinite',
              }}
            />
            <span
              className="pointer-events-none absolute inset-0 rounded-full border"
              style={{
                borderColor: meta.ringColor,
                animation: 'neural-orb-ripple 2.1s ease-out 1.05s infinite',
              }}
            />
          </>
        )}

        {/* Swirling conic Siri / Gemini-inspired ring */}
        <div
          className={`pointer-events-none absolute inset-[4%] rounded-full ${
            meta.fast ? 'animate-neural-orb-spin-fast' : 'animate-neural-orb-spin'
          }`}
          style={{
            padding: Math.max(2, Math.round(size * 0.022)),
            background: isError
              ? 'conic-gradient(from 0deg, #f43f5e, #fb7185, #7657d9, #f43f5e)'
              : 'conic-gradient(from 0deg, rgba(118,87,217,0.95), rgba(115,151,232,0.9), rgba(167,139,250,0.55), rgba(56,189,248,0.65), rgba(118,87,217,0.95))',
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />

        {/* Inner translucent sphere glow */}
        <div
          className="pointer-events-none absolute inset-[10%] rounded-full transition-all duration-500"
          style={{
            background: isError
              ? 'radial-gradient(circle at 35% 30%, rgba(244,63,94,0.28), rgba(23,28,43,0.45) 70%)'
              : 'radial-gradient(circle at 32% 28%, rgba(115,151,232,0.30), rgba(118,87,217,0.18) 52%, rgba(11,13,20,0.25) 100%)',
            boxShadow: isActive
              ? `inset 0 0 28px ${meta.glowColor}`
              : 'inset 0 0 18px rgba(118,87,217,0.16)',
          }}
        />

        {/* Subtle voice/response wave bars centered at bottom */}
        {meta.showBars && (
          <div className="pointer-events-none absolute bottom-[12%] flex h-4 items-center gap-[3px]">
            {[0, 0.14, 0.28, 0.18, 0.06].map((delay, idx) => (
              <span
                key={idx}
                className="w-[3px] rounded-full bg-gradient-to-t from-[#7657D9] to-[#7397E8]"
                style={{
                  height: idx === 2 ? '16px' : idx === 1 || idx === 3 ? '12px' : '8px',
                  animation: `neural-bar-wave 0.72s ease-in-out ${delay}s infinite`,
                }}
              />
            ))}
          </div>
        )}
      </div>

      {showLabel && (
        <span
          className={`mt-2 text-[11px] font-medium tracking-wide ${
            isError ? 'text-rose-400' : 'text-[var(--text-muted)]'
          }`}
        >
          {meta.label}
        </span>
      )}
    </div>
  );
}

/**
 * Compact inline orb button/indicator for headers, AI widget bars, and voice triggers.
 */
export function NeuralVoiceBars({ active }: { active: boolean }) {
  return (
    <span className="inline-flex h-4 items-center gap-[2.5px]" aria-hidden="true">
      {[0, 0.15, 0.3, 0.18, 0.08].map((delay, idx) => (
        <span
          key={idx}
          className={`w-[2.5px] rounded-full transition-colors ${
            active
              ? 'bg-gradient-to-t from-[#7657D9] to-[#7397E8]'
              : 'bg-[var(--text-muted)] opacity-70'
          }`}
          style={{
            height: idx === 2 ? '14px' : idx === 1 || idx === 3 ? '10px' : '6px',
            animation: active
              ? `neural-bar-wave 0.65s ease-in-out ${delay}s infinite`
              : 'none',
          }}
        />
      ))}
    </span>
  );
}
