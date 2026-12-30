import { useState } from 'react';
import { CheckCircle2, Clock, PlusCircle } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

export function TimerExpiredModal() {
  const {
    activeTimer,
    expiredModalOpen,
    setExpiredModalOpen,
    setActiveTimer,
    bumpDataVersion,
    pushToast,
  } = useAppStore();

  const [extendMode, setExtendMode] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(15);
  const [busy, setBusy] = useState(false);

  if (
    !expiredModalOpen ||
    !activeTimer ||
    activeTimer.status !== 'expired' ||
    activeTimer.remainingSeconds > 0
  ) {
    return null;
  }

  const handleMarkCompleted = async () => {
    setBusy(true);
    try {
      const res = await window.studyforge.completeTimerTopic();
      setActiveTimer(res.timer);
      setExpiredModalOpen(false);
      setExtendMode(false);
      bumpDataVersion();
      pushToast(
        'success',
        res.revisionsScheduled > 0
          ? `Topic completed! ${res.revisionsScheduled} spaced-repetition revisions scheduled (+3d, +7d, +30d).`
          : 'Study session completed and logged.'
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to complete topic');
    } finally {
      setBusy(false);
    }
  };

  const handleExtend = async (mins: number) => {
    if (!Number.isFinite(mins) || mins < 1) return;
    setBusy(true);
    try {
      const updated = await window.studyforge.extendTimer(Math.round(mins));
      setActiveTimer(updated);
      setExpiredModalOpen(false);
      setExtendMode(false);
      bumpDataVersion();
      pushToast('info', `Timer extended by ${Math.round(mins)} minutes.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to extend timer');
    } finally {
      setBusy(false);
    }
  };

  const handleNextPomodoro = async () => {
    setBusy(true);
    try {
      const updated = await window.studyforge.advancePomodoroPhase();
      setActiveTimer(updated);
      setExpiredModalOpen(false);
      setExtendMode(false);
      bumpDataVersion();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to advance Pomodoro');
    } finally {
      setBusy(false);
    }
  };

  const handleDismissStop = async () => {
    setBusy(true);
    try {
      const updated = await window.studyforge.stopTimer();
      setActiveTimer(updated);
      setExpiredModalOpen(false);
      setExtendMode(false);
      bumpDataVersion();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sf-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
      <div className="neural-card sf-modal-in w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Time&apos;s Up — Did you complete this topic?
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {activeTimer.topicTitle} ({activeTimer.subjectName})
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
          Actual time logged this session:{' '}
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
            {Math.max(1, Math.round(activeTimer.elapsedSeconds / 60))} min
          </span>
        </div>

        {!extendMode ? (
          <div className="mt-5 space-y-2.5">
            <button
              disabled={busy}
              onClick={handleMarkCompleted}
              className="sf-btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm"
            >
              <CheckCircle2 className="h-4 w-4" />
              Mark as completed
            </button>

            <button
              disabled={busy}
              onClick={() => setExtendMode(true)}
              className="sf-btn-secondary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm"
            >
              <PlusCircle className="h-4 w-4 text-[var(--accent-primary)]" />
              Extend time
            </button>

            {activeTimer.mode === 'pomodoro' && (
              <button
                disabled={busy}
                onClick={handleNextPomodoro}
                className="w-full rounded-xl px-4 py-2 text-xs font-semibold text-[var(--accent-text)] transition hover:bg-[var(--bg-elevated)]"
              >
                Start next Pomodoro phase (
                {activeTimer.pomodoroPhase === 'focus' ? 'Break' : 'Focus'})
              </button>
            )}

            <button
              disabled={busy}
              onClick={handleDismissStop}
              className="w-full rounded-xl px-4 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Close &amp; save progress without completing
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Choose extension duration:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[10, 15, 30].map((mins) => (
                <button
                  key={mins}
                  disabled={busy}
                  onClick={() => handleExtend(mins)}
                  className="sf-btn-secondary min-h-[42px] rounded-xl py-2 text-xs font-semibold"
                >
                  +{mins} min
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={240}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(Math.max(1, Number(e.target.value)))}
                className="neural-input w-24 rounded-xl px-3 py-2 text-sm"
              />
              <span className="text-xs text-[var(--text-muted)]">custom minutes</span>
              <button
                disabled={busy}
                onClick={() => handleExtend(customMinutes)}
                className="sf-btn-primary ml-auto rounded-xl px-4 py-2 text-xs"
              >
                Start Extension
              </button>
            </div>
            <button
              onClick={() => setExtendMode(false)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              ← Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
