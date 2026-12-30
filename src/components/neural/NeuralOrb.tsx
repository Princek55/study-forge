import type { AiOrbState } from '@/stores/useUiPreferences';

interface NeuralOrbProps {
  state: AiOrbState;
  size?: number;
  className?: string;
  showLabel?: boolean;
}

const STATE_META: Record<
  AiOrbState,
  { label: string; ringColor: string; fast: boolean; showBars: boolean; isError?: boolean }
> = {
  idle: {
    label: 'Ready',
    ringColor: '#BAE6FD',
    fast: false,
    showBars: false,
  },
  listening: {
    label: 'Listening...',
    ringColor: '#0284C7',
    fast: true,
    showBars: true,
  },
  processing: {
    label: 'Processing...',
    ringColor: '#0EA5E9',
    fast: true,
    showBars: false,
  },
  thinking: {
    label: 'Thinking...',
    ringColor: '#0284C7',
    fast: true,
    showBars: false,
  },
  responding: {
    label: 'Responding...',
    ringColor: '#0EA5E9',
    fast: true,
    showBars: true,
  },
  speaking: {
    label: 'Speaking...',
    ringColor: '#0284C7',
    fast: true,
    showBars: true,
  },
  error: {
    label: 'Attention needed',
    ringColor: '#F43F5E',
    fast: false,
    showBars: false,
    isError: true,
  },
};

export function NeuralOrb({
  state,
  size = 160,
  className = '',
  showLabel = false,
}: NeuralOrbProps) {
  const meta = STATE_META[state];
  const isError = Boolean(meta.isError);
  const isActive = state !== 'idle';

  return (
    <div className={`relative inline-flex flex-col items-center justify-center ${className}`}>
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {/* Subtle ripple rings for active voice/thinking states */}
        {isActive && !isError && (
          <>
            <span
              className="pointer-events-none absolute inset-0 rounded-full border-2"
              style={{
                borderColor: meta.ringColor,
                opacity: 0.45,
                animation: 'neural-orb-ripple 2.1s ease-out infinite',
              }}
            />
            <span
              className="pointer-events-none absolute inset-0 rounded-full border"
              style={{
                borderColor: meta.ringColor,
                opacity: 0.35,
                animation: 'neural-orb-ripple 2.1s ease-out 1.05s infinite',
              }}
            />
          </>
        )}

        {/* Clean solid-stroke sky blue ring */}
        <div
          className={`pointer-events-none absolute inset-[4%] rounded-full border-2 ${
            meta.fast ? 'animate-neural-orb-pulse' : ''
          }`}
          style={{
            borderColor: meta.ringColor,
            backgroundColor: isError ? 'rgba(244,63,94,0.08)' : 'var(--accent-soft)',
            opacity: isActive ? 0.95 : 0.75,
          }}
        />

        {/* Subtle voice/response wave bars centered at bottom */}
        {meta.showBars && (
          <div className="pointer-events-none absolute bottom-[12%] flex h-4 items-center gap-[3px]">
            {[0, 0.14, 0.28, 0.18, 0.06].map((delay, idx) => (
              <span
                key={idx}
                className="w-[3px] rounded-full bg-[var(--accent-primary)]"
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
          className={`mt-2 text-[11px] font-semibold tracking-wide ${
            isError ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--text-muted)]'
          }`}
        >
          {meta.label}
        </span>
      )}
    </div>
  );
}

/**
 * Compact inline indicator for AI voice triggers.
 */
export function NeuralVoiceBars({ active }: { active: boolean }) {
  return (
    <span className="inline-flex h-4 items-center gap-[2.5px]" aria-hidden="true">
      {[0, 0.15, 0.3, 0.18, 0.08].map((delay, idx) => (
        <span
          key={idx}
          className={`w-[2.5px] rounded-full transition-colors ${
            active ? 'bg-[var(--accent-primary)]' : 'bg-[var(--text-muted)] opacity-70'
          }`}
          style={{
            height: idx === 2 ? '14px' : idx === 1 || idx === 3 ? '10px' : '6px',
            animation: active ? `neural-bar-wave 0.65s ease-in-out ${delay}s infinite` : 'none',
          }}
        />
      ))}
    </span>
  );
}
