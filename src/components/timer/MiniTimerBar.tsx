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
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#23293B] bg-[#141824] px-3.5 py-2 md:px-6">
      <div className="flex min-w-0 items-center gap-2 md:gap-3">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            activeTimer.status === 'running'
              ? 'animate-pulse bg-emerald-400'
              : activeTimer.status === 'expired'
              ? 'bg-rose-400'
              : 'bg-amber-400'
          }`}
        />
        <span className="truncate text-xs font-medium text-white">{activeTimer.topicTitle}</span>
        <span className="hidden text-xs text-[#7E879F] sm:inline">· {activeTimer.subjectName}</span>
        <span className="hidden rounded border border-[#2B3348] bg-[#10131C] px-2 py-0.5 text-[10px] uppercase text-[#93C5FD] sm:inline">
          {activeTimer.mode === 'pomodoro' ? `Pomodoro (${activeTimer.pomodoroPhase.replace('_', ' ')})` : 'Topic Timer'}
        </span>
      </div>

      <div className="flex items-center gap-2 md:gap-3">
        <span className="font-mono-timer text-sm font-semibold text-white">
          {formatSecondsClock(activeTimer.remainingSeconds)}
        </span>

        {activeTimer.status === 'expired' ? (
          <button
            onClick={() => setExpiredModalOpen(true)}
            className="rounded-md bg-[#7C5CFC] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#6D4AF0]"
          >
            Resolve Timer
          </button>
        ) : (
          <button
            onClick={togglePause}
            className="flex items-center gap-1 rounded-md border border-[#2B3348] bg-[#1A1F2E] px-2.5 py-1 text-xs text-white hover:border-[#49557A]"
          >
            {activeTimer.status === 'running' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {activeTimer.status === 'running' ? 'Pause' : 'Resume'}
          </button>
        )}

        <button
          onClick={() => setSection('focus')}
          className="flex items-center gap-1 rounded-md border border-[#7C5CFC]/35 bg-[#7C5CFC]/15 px-2.5 py-1 text-xs text-[#C4B5FD] hover:bg-[#7C5CFC]/25"
        >
          <Headphones className="h-3.5 w-3.5" />
          Focus Mode
        </button>

        <button
          onClick={stopTimer}
          title="Stop & save session"
          className="rounded-md p-1 text-[#7E879F] hover:bg-[#1E2436] hover:text-rose-300"
        >
          <Square className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
