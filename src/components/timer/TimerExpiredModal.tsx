import { useState } from 'react';
import { CheckCircle2, Clock, PlusCircle } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

/**
 * Completion Popup shown strictly when the study timer reaches 00:00.
 * Extension options are ONLY available inside this post-expiry state.
 */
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

  if (!expiredModalOpen || !activeTimer || activeTimer.status !== 'expired' || activeTimer.remainingSeconds > 0) {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#2E354B] bg-[#131620] p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#7C5CFC]/40 bg-[#7C5CFC]/15 text-[#A78BFA]">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">Time&apos;s Up — Did you complete this topic?</h2>
            <p className="text-xs text-[#8C95AD]">
              {activeTimer.topicTitle} ({activeTimer.subjectName})
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-[#23293B] bg-[#0F121A] px-3.5 py-2.5 text-xs text-[#A5AFC7]">
          Actual time logged this session:{' '}
          <span className="font-semibold text-white tabular-nums">
            {Math.max(1, Math.round(activeTimer.elapsedSeconds / 60))} min
          </span>
        </div>

        {!extendMode ? (
          <div className="mt-5 space-y-2.5">
            <button
              disabled={busy}
              onClick={handleMarkCompleted}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#7C5CFC] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#6D4AF0] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Mark as completed
            </button>

            <button
              disabled={busy}
              onClick={() => setExtendMode(true)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#2F3750] bg-[#1A1F2E] px-4 py-2.5 text-sm font-medium text-[#E6E8F0] transition hover:border-[#49557A] hover:bg-[#22283B] disabled:opacity-50"
            >
              <PlusCircle className="h-4 w-4 text-[#60A5FA]" />
              Extend time
            </button>

            {activeTimer.mode === 'pomodoro' && (
              <button
                disabled={busy}
                onClick={handleNextPomodoro}
                className="w-full rounded-lg border border-[#252B3D] bg-transparent px-4 py-2 text-xs font-medium text-[#93C5FD] transition hover:bg-[#181D2B]"
              >
                Start next Pomodoro phase ({activeTimer.pomodoroPhase === 'focus' ? 'Break' : 'Focus'})
              </button>
            )}

            <button
              disabled={busy}
              onClick={handleDismissStop}
              className="w-full rounded-lg px-4 py-1.5 text-xs text-[#7E879F] hover:text-white"
            >
              Close & save progress without completing
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <p className="text-xs font-medium text-[#A5AFC7]">Choose extension duration:</p>
            <div className="grid grid-cols-3 gap-2">
              {[10, 15, 30].map((mins) => (
                <button
                  key={mins}
                  disabled={busy}
                  onClick={() => handleExtend(mins)}
                  className="rounded-lg border border-[#2D354B] bg-[#1A1E2B] py-2 text-xs font-medium text-white hover:border-[#7C5CFC]"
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
                className="w-24 rounded-lg border border-[#2C3349] bg-[#0E1119] px-3 py-2 text-sm text-white focus:border-[#7C5CFC] focus:outline-none"
              />
              <span className="text-xs text-[#8C95AD]">custom minutes</span>
              <button
                disabled={busy}
                onClick={() => handleExtend(customMinutes)}
                className="ml-auto rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
              >
                Start Extension
              </button>
            </div>
            <button
              onClick={() => setExtendMode(false)}
              className="text-xs text-[#7E879F] hover:text-white"
            >
              ← Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
