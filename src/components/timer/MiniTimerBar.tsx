import { Headphones, Pause, Play, Square } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { formatSecondsClock } from '@/components/common/CommonUi';

export function MiniTimerBar() {
  const { activeTimer, setActiveTimer, setSection, setExpiredModalOpen, pushToast } = useAppStore();

  if (!activeTimer || activeTimer.status === 'idle') return null;

  const togglePause = async () => {
    try {
      const next =
        activeTimer.status === 'running'
          ? await window.studyforge.pauseTimer()
          : await window.studyforge.resumeTimer();
      setActiveTimer(next);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Timer action failed');
    }
  };

  const stopTimer = async () => {
    const next = await window.studyforge.stopTimer();
    setActiveTimer(next);
  };

  return (
    <div className="mx-4 mb-1 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#7657D9]/30 bg-[var(--bg-card)] px-4 py-2 shadow-sm md:mx-7">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            activeTimer.status === 'running'
              ? 'animate-pulse bg-emerald-400'
              : activeTimer.status === 'expired'
              ? 'bg-rose-400'
              : 'bg-amber-400'
          }`}
        />
        <span className="truncate text-xs font-medium text-[var(--text-primary)]">
          {activeTimer.topicTitle}
        </span>
        <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
          · {activeTimer.subjectName}
        </span>
        <span className="hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] uppercase text-[#7397E8] sm:inline">
          {activeTimer.mode === 'pomodoro'
            ? `Pomodoro (${activeTimer.pomodoroPhase.replace('_', ' ')})`
            : 'Topic Timer'}
        </span>
      </div>

      <div className="flex items-center gap-2 md:gap-2.5">
        <span className="font-mono-timer text-sm font-semibold text-[var(--text-primary)]">
          {formatSecondsClock(activeTimer.remainingSeconds)}
        </span>

        {activeTimer.status === 'expired' ? (
          <button
            onClick={() => setExpiredModalOpen(true)}
            className="rounded-lg bg-[#7657D9] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#6747CC]"
          >
            Resolve Timer
          </button>
        ) : (
          <button
            onClick={togglePause}
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-primary)] hover:border-[#7657D9]/50"
          >
            {activeTimer.status === 'running' ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {activeTimer.status === 'running' ? 'Pause' : 'Resume'}
          </button>
        )}

        <button
          onClick={() => setSection('focus')}
          className="flex items-center gap-1 rounded-lg border border-[#7657D9]/35 bg-[#7657D9]/15 px-2.5 py-1 text-xs font-medium text-[#8E72F5] hover:bg-[#7657D9]/25"
        >
          <Headphones className="h-3.5 w-3.5" />
          Focus Room
        </button>

        <button
          onClick={stopTimer}
          title="Stop & save session"
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-rose-400"
        >
          <Square className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
