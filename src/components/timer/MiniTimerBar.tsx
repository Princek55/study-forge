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
    <div className="neural-card mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2 md:mx-7">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
            activeTimer.status === 'running'
              ? 'animate-pulse bg-emerald-500'
              : activeTimer.status === 'expired'
              ? 'bg-rose-500'
              : 'bg-amber-500'
          }`}
        />
        <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
          {activeTimer.topicTitle}
        </span>
        <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
          · {activeTimer.subjectName}
        </span>
        <span className="hidden rounded-md border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--accent-text)] sm:inline">
          {activeTimer.mode === 'pomodoro'
            ? `Pomodoro (${activeTimer.pomodoroPhase.replace('_', ' ')})`
            : 'Topic Timer'}
        </span>
      </div>

      <div className="flex items-center gap-2 md:gap-2.5">
        <span className="font-mono-timer text-sm font-bold text-[var(--text-primary)]">
          {formatSecondsClock(activeTimer.remainingSeconds)}
        </span>

        {activeTimer.status === 'expired' ? (
          <button
            onClick={() => setExpiredModalOpen(true)}
            className="sf-btn-primary rounded-lg px-3 py-1.5 text-xs"
          >
            Resolve Timer
          </button>
        ) : (
          <button
            onClick={togglePause}
            className="sf-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs"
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
          className="sf-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-text)]"
        >
          <Headphones className="h-3.5 w-3.5" />
          Focus
        </button>

        <button
          onClick={stopTimer}
          title="Stop & save session"
          aria-label="Stop timer"
          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
        >
          <Square className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
