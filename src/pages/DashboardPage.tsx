import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  ExternalLink,
  Link2,
  Mic,
  MicOff,
  Play,
  Plus,
  Sparkles,
  Square,
  Trophy,
  WifiOff,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardSummary } from '@shared/types';
import { formatMinutesReadable, toLocalDateString } from '@shared/dateUtils';
import { SimpleMarkdown, formatSecondsClock } from '@/components/common/CommonUi';
import { RexifyLogoMark } from '@/components/neural/NeuralLogo';
import { NeuralMemoji } from '@/components/neural/NeuralMemoji';
import { NeuralVoiceBars } from '@/components/neural/NeuralOrb';
import { NEURAL_CONFIG, isValidSafeUrl, openSafeExternalUrl } from '@/config/neuralConfig';
import { useVoiceAssistant } from '@/hooks/useVoiceAssistant';
import { useAppStore } from '@/stores/useAppStore';
import { useUiPreferences } from '@/stores/useUiPreferences';

function getGreetingPrefix(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatTodayDisplay(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function getMonthGrid(
  year: number,
  monthIndex: number
): Array<{ dateStr: string; day: number; inMonth: boolean }> {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const prevMonthDays = new Date(year, monthIndex, 0).getDate();

  const cells: Array<{ dateStr: string; day: number; inMonth: boolean }> = [];
  const pad = (n: number) => String(n).padStart(2, '0');

  for (let i = startWeekday - 1; i >= 0; i -= 1) {
    const d = prevMonthDays - i;
    const prevDate = new Date(year, monthIndex - 1, d);
    cells.push({
      dateStr: `${prevDate.getFullYear()}-${pad(prevDate.getMonth() + 1)}-${pad(d)}`,
      day: d,
      inMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push({
      dateStr: `${year}-${pad(monthIndex + 1)}-${pad(d)}`,
      day: d,
      inMonth: true,
    });
  }

  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d += 1) {
    const nextDate = new Date(year, monthIndex + 1, d);
    cells.push({
      dateStr: `${nextDate.getFullYear()}-${pad(nextDate.getMonth() + 1)}-${pad(d)}`,
      day: d,
      inMonth: false,
    });
  }
  return cells;
}

export function DashboardPage() {
  const {
    authUser,
    activeTimer,
    settings,
    isOnline,
    setSection,
    setChatOpen,
    setActiveTimer,
    setRevisionBadges,
    bumpDataVersion,
    dataVersion,
    pushToast,
  } = useAppStore();

  const {
    memojiGender,
    setMemojiGender,
    memojiExpression,
    memojiBubble,
    aiOrbState,
    setMemojiState,
    setAiOrbState,
    calendarEvents,
    voiceAutoSpeak,
  } = useUiPreferences();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const todayStr = toLocalDateString();

  const [aiQuery, setAiQuery] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiReply, setAiReply] = useState<string | null>(null);

  const handleAskNeural = async (
    text: string,
    kind: 'chat' | 'explain' | 'short_notes' | 'summarize' = 'chat'
  ) => {
    const trimmed = text.trim();
    if (!trimmed || aiBusy) return;
    if (!isOnline) {
      pushToast('info', 'AI responses require an internet connection.');
      return;
    }
    setAiBusy(true);
    setAiReply(null);
    setAiOrbState('thinking');
    setMemojiState('thinking', 'Thinking...');
    try {
      const res = await window.studyforge.sendAiMessage({
        message: trimmed,
        language: settings?.defaultLanguage ?? 'english',
        taskKind: kind,
      });
      setAiReply(res.assistantMessage.content);
      setAiQuery('');
      setAiOrbState('responding');
      setMemojiState('encouraging', 'Here you go!');
      bumpDataVersion();
      if (voiceAutoSpeak) {
        const spoken = voice.speak(res.assistantMessage.content);
        if (!spoken.ok && spoken.error) {
          pushToast('info', spoken.error);
        }
      } else {
        window.setTimeout(() => {
          setAiOrbState('idle');
          setMemojiState('happy', null);
        }, 2600);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Tutor';
      setAiOrbState('error');
      setMemojiState('surprised', 'Check AI key in Settings!');
      pushToast('error', msg);
      window.setTimeout(() => {
        setAiOrbState('idle');
        setMemojiState('happy', null);
      }, 2800);
    } finally {
      setAiBusy(false);
    }
  };

  const voice = useVoiceAssistant({
    onFinalTranscript: (transcript) => {
      setAiQuery(transcript);
      void handleAskNeural(transcript, 'chat');
    },
  });

  useEffect(() => {
    let active = true;
    void window.studyforge
      .getDashboardSummary()
      .then((res) => {
        if (!active) return;
        setSummary(res);
        setRevisionBadges(res.overdueRevisionsCount, res.dueTodayRevisionsCount);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dataVersion, setRevisionBadges]);

  const monthCells = useMemo(() => getMonthGrid(calYear, calMonth), [calYear, calMonth]);

  const eventDatesSet = useMemo(() => {
    const s = new Set<string>();
    for (const ev of calendarEvents) s.add(ev.date);
    if (summary) {
      for (const ex of summary.upcomingExams) s.add(ex.examDate);
    }
    return s;
  }, [calendarEvents, summary]);

  const nextUpcomingEvent = useMemo(() => {
    const upcoming = calendarEvents
      .filter((e) => e.date >= todayStr)
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
    return upcoming[0] ?? null;
  }, [calendarEvents, todayStr]);

  const handleShiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  const handleQuickStartFocus = async () => {
    if (activeTimer && activeTimer.status !== 'idle') {
      setSection('focus');
      return;
    }
    const mins = settings?.pomodoroFocusMinutes ?? 25;
    try {
      const state = await window.studyforge.startTimer({
        topicId: null,
        mode: 'pomodoro',
        durationMinutes: mins,
      });
      setActiveTimer(state);
      bumpDataVersion();
      pushToast('info', `Started ${mins}m Pomodoro focus session.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to start focus timer');
    }
  };

  const displayName = useMemo(() => {
    const raw = authUser?.fullName?.trim();
    if (raw) return raw.split(/\s+/)[0];
    const emailPrefix = authUser?.email?.split('@')[0];
    return emailPrefix || 'Learner';
  }, [authUser]);

  if (loading && !summary) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-[var(--text-muted)]">
        Loading STUDYFORGE dashboard...
      </div>
    );
  }

  if (!summary) return null;

  const todayGoalPercent =
    summary.dailyGoalMinutes > 0
      ? Math.min(100, Math.round((summary.totalStudyMinutesToday / summary.dailyGoalMinutes) * 100))
      : 0;

  const hasRunningTimer = activeTimer && activeTimer.status !== 'idle';
  const focusClock = hasRunningTimer
    ? formatSecondsClock(activeTimer.remainingSeconds)
    : `${String(settings?.pomodoroFocusMinutes ?? 25).padStart(2, '0')}:00`;
  const focusRingPct =
    hasRunningTimer && activeTimer.plannedSeconds > 0
      ? Math.min(
          100,
          Math.max(
            4,
            Math.round(
              ((activeTimer.plannedSeconds - activeTimer.remainingSeconds) /
                activeTimer.plannedSeconds) *
                100
            )
          )
        )
      : todayGoalPercent || 12;

  const ringRadius = 38;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (focusRingPct / 100) * ringCirc;

  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  });

  const bubbleMessage =
    memojiBubble ??
    (!isOnline
      ? 'Offline mode active!'
      : summary.overdueRevisionsCount > 0
      ? `${summary.overdueRevisionsCount} revision${summary.overdueRevisionsCount > 1 ? 's' : ''} ready!`
      : summary.currentStreak > 0
      ? `${summary.currentStreak}-day streak! Keep going.`
      : 'Ready to learn today?');

  return (
    <div className="space-y-5 pb-4">
      {/* Main Top Section */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="flex flex-col justify-between gap-5 xl:col-span-8">
          <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
            {/* Greeting + KPI Cards */}
            <div className="space-y-4 lg:col-span-7">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-[28px]">
                  {getGreetingPrefix()}, {displayName}.
                </h1>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Your next breakthrough starts here. · {formatTodayDisplay()}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="neural-card rounded-2xl p-3.5 hover:border-[var(--border-strong)]">
                  <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div className="text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {formatMinutesReadable(summary.totalStudyMinutesAllTime)}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                    Total Study Time
                  </div>
                </div>

                <div className="neural-card rounded-2xl p-3.5 hover:border-[var(--border-strong)]">
                  <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <div className="text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {String(summary.subjectProgress.length).padStart(2, '0')}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                    Courses Enrolled
                  </div>
                </div>

                <div className="neural-card rounded-2xl p-3.5 hover:border-[var(--border-strong)]">
                  <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div className="text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {String(summary.completedTopicsCount).padStart(2, '0')}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                    Lessons Done
                  </div>
                </div>

                <div className="neural-card rounded-2xl p-3.5 hover:border-[var(--border-strong)]">
                  <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <Trophy className="h-4 w-4" />
                  </div>
                  <div className="text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {todayGoalPercent}%
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">Daily Goal</div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-500"
                      style={{ width: `${todayGoalPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Center Companion Avatar */}
            <div className="flex flex-col items-center justify-center py-2 lg:col-span-5">
              <NeuralMemoji
                gender={memojiGender}
                expression={memojiExpression}
                orbState={aiOrbState}
                size={172}
                bubble={bubbleMessage}
              />

              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (voice.isListening) voice.stopListening();
                    else voice.startListening();
                  }}
                  title={
                    voice.isRecognitionSupported
                      ? voice.isListening
                        ? 'Stop listening'
                        : 'Talk to STUDYFORGE'
                      : 'Voice input not supported on this device'
                  }
                  aria-label={voice.isListening ? 'Stop listening' : 'Voice input'}
                  className={`flex h-10 w-10 items-center justify-center rounded-full border transition ${
                    voice.isListening
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)]'
                  }`}
                >
                  {voice.isListening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>

                {voice.isSpeaking ? (
                  <button
                    type="button"
                    onClick={voice.stopSpeaking}
                    className="flex h-10 items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 text-[11px] font-semibold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                  >
                    <Square className="h-3 w-3" /> Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setChatOpen(true)}
                    className="sf-btn-secondary flex h-10 items-center gap-2 rounded-full px-3 text-[11px]"
                    title="Open Full-Screen Chatbot"
                  >
                    <NeuralVoiceBars
                      active={
                        aiOrbState === 'listening' ||
                        aiOrbState === 'speaking' ||
                        aiOrbState === 'thinking'
                      }
                    />
                    <span>Chat</span>
                  </button>
                )}

                <div className="flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5 text-[10.5px]">
                  {(['female', 'male'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setMemojiGender(g)}
                      title={`${g === 'female' ? 'Female' : 'Male'} voice`}
                      className={`min-h-[32px] rounded-full px-2.5 py-1 font-semibold transition ${
                        memojiGender === g
                          ? 'bg-[var(--accent-primary)] text-white dark:text-[#082f49]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {g === 'male' ? 'M' : 'F'}
                    </button>
                  ))}
                </div>
              </div>

              {(voice.interimTranscript || voice.voiceError) && (
                <p
                  className={`mt-1.5 max-w-[240px] truncate text-center text-[11px] ${
                    voice.voiceError
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-[var(--accent-text)]'
                  }`}
                >
                  {voice.voiceError ?? voice.interimTranscript}
                </p>
              )}
            </div>
          </div>

          {/* Quick AI Assistant Bar */}
          <div className="neural-card rounded-2xl p-5">
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <Sparkles className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Quick AI Assistant
                    </h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {isOnline ? 'Ask. Learn. Grow.' : 'Offline — AI responses require internet'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline"
                >
                  Open Full Chat <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {!isOnline && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-amber-200">
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                  <span>You can still open chat history via the floating bubble anytime.</span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAskNeural(aiQuery, 'chat');
                }}
                className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] py-1.5 pr-1.5 pl-4 transition focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[#0284C7]/15"
              >
                <NeuralVoiceBars active={aiBusy || voice.isListening} />
                <input
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  placeholder={isOnline ? 'Ask STUDYFORGE anything...' : 'Offline — connect to ask AI'}
                  className="min-h-[34px] w-full bg-transparent text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={aiBusy || !aiQuery.trim() || !isOnline}
                  aria-label="Send message to AI Tutor"
                  className="sf-btn-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </form>

              <div className="flex flex-wrap gap-2">
                {[
                  {
                    label: 'Explain this',
                    action: () =>
                      void handleAskNeural(
                        'Explain the most urgent topic in my study plan simply with a clear example.',
                        'explain'
                      ),
                  },
                  {
                    label: 'Generate notes',
                    action: () =>
                      void handleAskNeural(
                        'Generate crisp, exam-ready bulleted short notes for my current priority topic.',
                        'short_notes'
                      ),
                  },
                  {
                    label: 'Create a quiz',
                    action: () => setSection('recall'),
                  },
                  {
                    label: 'Summarize chapter',
                    action: () =>
                      void handleAskNeural(
                        'Summarize what I should revise today based on my active subjects and overdue items.',
                        'summarize'
                      ),
                  },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={aiBusy || (chip.label !== 'Create a quiz' && !isOnline)}
                    onClick={chip.action}
                    className="sf-btn-secondary min-h-[34px] rounded-full px-3 py-1 text-[11px] disabled:opacity-50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {aiReply && (
                <div className="sf-modal-in max-h-40 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                  <SimpleMarkdown content={aiReply} />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Mini Calendar */}
        <div className="neural-card flex flex-col rounded-2xl p-4 xl:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-[var(--accent-primary)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Calendar</h2>
            </div>
            <button
              type="button"
              onClick={() => setSection('calendar')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
            >
              View all <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="mb-2.5 flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => handleShiftMonth(-1)}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-semibold text-[var(--text-primary)]">{monthLabel}</span>
            <button
              type="button"
              onClick={() => handleShiftMonth(1)}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center text-[10px] font-semibold text-[var(--text-muted)]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center text-[11px] tabular-nums">
            {monthCells.map((cell) => {
              const isToday = cell.dateStr === todayStr;
              const hasEvent = eventDatesSet.has(cell.dateStr);
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSection('calendar')}
                  className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full transition ${
                    isToday
                      ? 'bg-[var(--accent-primary)] font-bold text-white dark:text-[#082f49]'
                      : cell.inMonth
                      ? 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                      : 'text-[var(--text-faint)] opacity-60'
                  }`}
                >
                  {cell.day}
                  {hasEvent && !isToday && (
                    <span className="absolute bottom-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-auto space-y-2.5 pt-4">
            {nextUpcomingEvent ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {nextUpcomingEvent.title}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      {nextUpcomingEvent.date === todayStr ? 'Today' : nextUpcomingEvent.date} ·{' '}
                      {nextUpcomingEvent.startTime}
                    </div>
                  </div>
                </div>
                {nextUpcomingEvent.url && isValidSafeUrl(nextUpcomingEvent.url) ? (
                  <button
                    type="button"
                    onClick={() => openSafeExternalUrl(nextUpcomingEvent.url!)}
                    className="sf-btn-secondary flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-semibold text-[var(--accent-text)]"
                    title="Open event link"
                  >
                    <ExternalLink className="h-3 w-3" /> Open
                  </button>
                ) : (
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]" />
                )}
              </div>
            ) : summary.upcomingExams.length > 0 ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {summary.upcomingExams[0].examName}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      {summary.upcomingExams[0].subjectName} ·{' '}
                      {summary.upcomingExams[0].daysRemaining}d left
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-3 py-2.5 text-center text-[11px] text-[var(--text-muted)]">
                No upcoming events scheduled
              </div>
            )}

            <button
              type="button"
              onClick={() => setSection('calendar')}
              className="sf-btn-primary flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Add Event
            </button>
          </div>
        </div>
      </div>

      {/* Continue Learning Row */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Continue Learning</h2>
          </div>
          <button
            type="button"
            onClick={() => setSection('subjects')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline"
          >
            View all <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {summary.subjectProgress.length === 0 ? (
          <div className="neural-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No courses enrolled yet
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Create your first subject in My Learning to track chapters, progress, and spaced
                repetition.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSection('subjects')}
              className="sf-btn-primary min-h-[40px] rounded-full px-4 py-2 text-xs"
            >
              + Add Course
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {summary.subjectProgress.slice(0, 3).map((sub) => (
              <div
                key={sub.id}
                onClick={() => setSection('subjects', sub.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSection('subjects', sub.id);
                }}
                className="neural-card neural-card-interactive group flex items-center justify-between gap-3 rounded-2xl p-4"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                    style={{ backgroundColor: sub.color || '#0284C7' }}
                  >
                    {sub.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {sub.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                      {sub.progressPercent}% Complete · {sub.completedTopics}/{sub.totalTopics}
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${sub.progressPercent}%`,
                          backgroundColor: sub.color || '#0284C7',
                        }}
                      />
                    </div>
                  </div>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] transition group-hover:bg-[var(--accent-primary)] group-hover:text-white">
                  <Play className="h-3.5 w-3.5 translate-x-[1px]" />
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bottom Bento Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Focus Room */}
        <div className="neural-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Focus Room</h2>
            <button
              type="button"
              onClick={() => setSection('focus')}
              className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
            >
              Open
            </button>
          </div>

          <div className="flex items-center gap-5">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  stroke="var(--bg-elevated)"
                  strokeWidth="7"
                  fill="none"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  stroke="var(--accent-primary)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono-timer text-sm font-bold text-[var(--text-primary)]">
                  {focusClock}
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <p className="text-xs text-[var(--text-muted)]">
                {hasRunningTimer
                  ? `Active: ${activeTimer.topicTitle}`
                  : 'Stay focused. Achieve more.'}
              </p>
              <button
                type="button"
                onClick={() => void handleQuickStartFocus()}
                className="sf-btn-primary min-h-[40px] rounded-full px-4 py-2 text-xs"
              >
                {hasRunningTimer ? 'Open Timer' : 'Start Focus'}
              </button>
            </div>
          </div>
        </div>

        {/* Learning Analytics / Weekly Progress */}
        <div className="neural-card rounded-2xl p-5 lg:col-span-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Your Progress</h2>
            <button
              type="button"
              onClick={() => setSection('analytics')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
            >
              View details <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="h-28 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.weeklyProgress}>
                <XAxis
                  dataKey="label"
                  stroke="var(--text-muted)"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '12px',
                    fontSize: '11px',
                    color: 'var(--text-primary)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="studyMinutes"
                  name="Minutes"
                  stroke="#0284C7"
                  strokeWidth={2.2}
                  fill="#E0F2FE"
                  fillOpacity={0.7}
                  dot={{ r: 3, fill: '#0284C7', strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* About Rexify Studio */}
        <div className="neural-card flex flex-col justify-between rounded-2xl p-4 lg:col-span-2">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <RexifyLogoMark size={22} />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                {NEURAL_CONFIG.companyName}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              Building intelligent tools for learners, dreamers, and creators.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSection('about')}
            className="sf-btn-secondary mt-3 inline-flex min-h-[36px] w-fit items-center gap-1 rounded-full px-3 py-1.5 text-[11px]"
          >
            Learn More <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        {/* Buy Me a Coffee */}
        <div className="neural-card flex flex-col items-center justify-between rounded-2xl p-4 text-center lg:col-span-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            <Coffee className="h-5 w-5" />
          </div>
          <div className="my-2">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Buy Me a Coffee
            </div>
            <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
              Help keep STUDYFORGE growing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSection('donate')}
            className="sf-btn-primary inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px]"
          >
            <Coffee className="h-3.5 w-3.5" /> Buy Coffee
          </button>
        </div>
      </div>
    </div>
  );
}
