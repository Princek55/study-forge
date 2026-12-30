import { useEffect, useState } from 'react';
import { CheckCircle2, Play, Plus, Timer } from 'lucide-react';
import type { DashboardSummary, Topic } from '@shared/types';
import { formatMinutesReadable, toLocalDateString } from '@shared/dateUtils';
import { Card, EmptyState, PriorityBadge, ProgressBar, StatusBadge } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

export function TodayStudyPage() {
  const { setActiveTimer, setSection, bumpDataVersion, dataVersion, pushToast } = useAppStore();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [allPending, setAllPending] = useState<Topic[]>([]);
  const [selectedTopicToAdd, setSelectedTopicToAdd] = useState<number | ''>('');
  const [customMinutesByTopic, setCustomMinutesByTopic] = useState<Record<number, number>>({});

  useEffect(() => {
    void window.studyforge.getDashboardSummary().then(setSummary);
    void window.studyforge.listTopics({ status: 'pending' }).then(setAllPending);
  }, [dataVersion]);

  const handleScheduleToday = async () => {
    if (!selectedTopicToAdd) return;
    const topic = allPending.find((t) => t.id === selectedTopicToAdd);
    if (!topic) return;
    await window.studyforge.upsertStudyPlan({
      topicId: topic.id,
      scheduledDate: toLocalDateString(),
      plannedMinutes: topic.estimatedMinutes,
      notes: '',
    });
    setSelectedTopicToAdd('');
    bumpDataVersion();
    pushToast('success', `Added "${topic.title}" to Today's Study.`);
  };

  const handleStartTimer = async (topic: Topic, mode: 'topic' | 'pomodoro') => {
    const mins =
      mode === 'pomodoro'
        ? summary?.dailyGoalMinutes
          ? 25
          : 25
        : customMinutesByTopic[topic.id] ?? topic.estimatedMinutes;
    const state = await window.studyforge.startTimer({
      topicId: topic.id,
      mode,
      durationMinutes: Math.max(1, mins),
    });
    setActiveTimer(state);
    bumpDataVersion();
    pushToast('info', `Started ${mode === 'pomodoro' ? 'Pomodoro' : `${mins}m`} timer for ${topic.title}`);
  };

  const handleComplete = async (topicId: number) => {
    const revs = await window.studyforge.completeTopic(topicId);
    bumpDataVersion();
    pushToast('success', `Topic completed! ${revs.length} spaced-repetition revisions scheduled.`);
  };

  if (!summary) return null;

  const goalPct =
    summary.dailyGoalMinutes > 0
      ? Math.min(100, Math.round((summary.totalStudyMinutesToday / summary.dailyGoalMinutes) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Today&apos;s Study</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Focus queue for {summary.todayDate} · Launch topic countdowns or Pomodoro sessions
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedTopicToAdd}
            onChange={(e) => setSelectedTopicToAdd(e.target.value ? Number(e.target.value) : '')}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="">Quick-add topic to today...</option>
            {allPending.map((t) => (
              <option key={t.id} value={t.id}>
                {t.subjectName}: {t.title}
              </option>
            ))}
          </select>
          <button
            onClick={handleScheduleToday}
            disabled={!selectedTopicToAdd}
            className="flex items-center gap-1 rounded-lg bg-[#0284C7] px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>
      </div>

      <Card>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--text-primary)]">Daily Study Goal Progress</span>
          <span className="text-[var(--text-muted)] tabular-nums">
            {formatMinutesReadable(summary.totalStudyMinutesToday)} /{' '}
            {formatMinutesReadable(summary.dailyGoalMinutes)} ({goalPct}%)
          </span>
        </div>
        <ProgressBar percent={goalPct} color="#0284C7" heightClass="h-2.5" />
      </Card>

      {summary.todayTopics.length === 0 ? (
        <EmptyState
          icon={<Timer className="h-5 w-5" />}
          title="Nothing queued for today yet"
          description="Select any pending topic above or organize your week in Weekly Planner."
          action={
            <button
              onClick={() => setSection('weekly')}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              Open Weekly Planner
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {summary.todayTopics.map((topic) => (
            <Card key={topic.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: topic.subjectColor ?? '#0284C7' }}
                    />
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{topic.title}</h3>
                    <PriorityBadge priority={topic.priority} />
                    <StatusBadge status={topic.status} isOverdue={topic.isOverdue} />
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {topic.subjectName} · Estimated: {topic.estimatedMinutes}m · Actual:{' '}
                    {topic.actualMinutes}m
                    {topic.deadlineDate ? ` · Deadline: ${topic.deadlineDate}` : ''}
                  </p>
                </div>

                {topic.status !== 'completed' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1">
                      <input
                        type="number"
                        min={1}
                        max={600}
                        value={customMinutesByTopic[topic.id] ?? topic.estimatedMinutes}
                        onChange={(e) =>
                          setCustomMinutesByTopic((prev) => ({
                            ...prev,
                            [topic.id]: Math.max(1, Number(e.target.value)),
                          }))
                        }
                        className="w-12 bg-transparent text-center text-xs text-[var(--text-primary)] focus:outline-none"
                      />
                      <span className="text-[11px] text-[var(--text-muted)]">min</span>
                    </div>
                    <button
                      onClick={() => handleStartTimer(topic, 'topic')}
                      className="flex items-center gap-1 rounded-lg bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0369A1]"
                    >
                      <Play className="h-3.5 w-3.5" /> Study Timer
                    </button>
                    <button
                      onClick={() => handleStartTimer(topic, 'pomodoro')}
                      className="rounded-lg border border-[#0284C7]/40 bg-[#0284C7]/15 px-3 py-1.5 text-xs font-medium text-[#0284C7] hover:bg-[#0284C7]/25"
                    >
                      Pomodoro
                    </button>
                    <button
                      onClick={() => handleComplete(topic.id)}
                      className="flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                    </button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
