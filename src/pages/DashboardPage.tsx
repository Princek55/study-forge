import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  Play,
  RotateCcw,
  Target,
} from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardSummary } from '@shared/types';
import { formatMinutesReadable } from '@shared/dateUtils';
import {
  Card,
  EmptyState,
  PriorityBadge,
  ProgressBar,
  StatCard,
  StatusBadge,
} from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

export function DashboardPage() {
  const { setSection, setActiveTimer, setRevisionBadges, bumpDataVersion, dataVersion, pushToast } =
    useAppStore();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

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

  const handleStartTopic = async (topicId: number, estimatedMinutes: number) => {
    try {
      const state = await window.studyforge.startTimer({
        topicId,
        mode: 'topic',
        durationMinutes: estimatedMinutes,
      });
      setActiveTimer(state);
      bumpDataVersion();
      pushToast('info', `Started ${estimatedMinutes}m timer.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to start timer');
    }
  };

  const handleCompleteTopic = async (topicId: number) => {
    try {
      const revs = await window.studyforge.completeTopic(topicId);
      bumpDataVersion();
      pushToast('success', `Topic completed! ${revs.length} revisions scheduled (+3d, +7d, +30d).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to complete topic');
    }
  };

  if (loading && !summary) {
    return <div className="p-8 text-sm text-[#8C95AD]">Loading workspace...</div>;
  }

  if (!summary) return null;

  const todayGoalPercent =
    summary.dailyGoalMinutes > 0
      ? Math.min(100, Math.round((summary.totalStudyMinutesToday / summary.dailyGoalMinutes) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">Study Dashboard</h1>
          <p className="mt-0.5 text-xs text-[#8C95AD]">
            Daily goal: {formatMinutesReadable(summary.totalStudyMinutesToday)} /{' '}
            {formatMinutesReadable(summary.dailyGoalMinutes)} ({todayGoalPercent}%) ·{' '}
            {summary.todayDate}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {summary.overdueRevisionsCount > 0 && (
            <button
              onClick={() => setSection('revisions')}
              className="flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
            >
              <AlertTriangle className="h-4 w-4" />
              {summary.overdueRevisionsCount} Overdue Revision
              {summary.overdueRevisionsCount > 1 ? 's' : ''}
            </button>
          )}
          <button
            onClick={() => setSection('subjects')}
            className="rounded-lg bg-[#7C5CFC] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#6D4AF0]"
          >
            + Manage Subjects & Topics
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Study Time"
          value={formatMinutesReadable(summary.totalStudyMinutesWeek)}
          sublabel={`Today: ${formatMinutesReadable(summary.totalStudyMinutesToday)} · All-time: ${formatMinutesReadable(summary.totalStudyMinutesAllTime)}`}
          icon={<Clock className="h-4 w-4" />}
          accent="blue"
        />
        <StatCard
          label="Topics Progress"
          value={`${summary.completedTopicsCount} / ${summary.completedTopicsCount + summary.pendingTopicsCount}`}
          sublabel={`${summary.pendingTopicsCount} pending · ${summary.overdueTopicsCount} overdue`}
          icon={<Target className="h-4 w-4" />}
          accent="purple"
        />
        <StatCard
          label="Revision Queue"
          value={summary.overdueRevisionsCount + summary.dueTodayRevisionsCount}
          sublabel={`${summary.overdueRevisionsCount} overdue · ${summary.dueTodayRevisionsCount} due today`}
          icon={<RotateCcw className="h-4 w-4" />}
          accent={summary.overdueRevisionsCount > 0 ? 'rose' : 'emerald'}
        />
        <StatCard
          label="Study Streak"
          value={`${summary.currentStreak} day${summary.currentStreak === 1 ? '' : 's'}`}
          sublabel={`Longest streak: ${summary.longestStreak} day${summary.longestStreak === 1 ? '' : 's'}`}
          icon={<Flame className="h-4 w-4" />}
          accent="amber"
        />
      </div>

      {/* Main Grid: Today's Topics & Weekly Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Today&apos;s Topics & Tasks</h2>
              <p className="text-xs text-[#7E879F]">Planned for today, due today, or overdue</p>
            </div>
            <button
              onClick={() => setSection('today')}
              className="flex items-center gap-1 text-xs font-medium text-[#A78BFA] hover:underline"
            >
              Open Today&apos;s Study <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {summary.todayTopics.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" />}
              title="No topics scheduled for today"
              description="Create subjects and schedule topics in Weekly Planner or My Subjects to populate today's study list."
              action={
                <button
                  onClick={() => setSection('subjects')}
                  className="rounded-lg border border-[#2F3750] bg-[#1A1F2E] px-3 py-1.5 text-xs font-medium text-white hover:border-[#7C5CFC]"
                >
                  Go to My Subjects
                </button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {summary.todayTopics.slice(0, 6).map((topic) => (
                <div
                  key={topic.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#23293B] bg-[#0F121A] px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: topic.subjectColor ?? '#7C5CFC' }}
                      />
                      <span className="truncate text-sm font-medium text-white">{topic.title}</span>
                      <PriorityBadge priority={topic.priority} />
                      <StatusBadge status={topic.status} isOverdue={topic.isOverdue} />
                    </div>
                    <div className="mt-1 text-xs text-[#7E879F]">
                      {topic.subjectName} · Est {topic.estimatedMinutes}m · Actual {topic.actualMinutes}m
                      {topic.deadlineDate ? ` · Due ${topic.deadlineDate}` : ''}
                    </div>
                  </div>

                  {topic.status !== 'completed' && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        onClick={() => handleStartTopic(topic.id, topic.estimatedMinutes)}
                        className="flex items-center gap-1 rounded-md border border-[#7C5CFC]/40 bg-[#7C5CFC]/15 px-2.5 py-1.5 text-xs font-medium text-[#C4B5FD] hover:bg-[#7C5CFC]/25"
                      >
                        <Play className="h-3 w-3" /> Start
                      </button>
                      <button
                        onClick={() => handleCompleteTopic(topic.id)}
                        className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                      >
                        Done
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Weekly Study Progress</h2>
              <p className="text-xs text-[#7E879F]">Minutes studied per day this week</p>
            </div>
            <button
              onClick={() => setSection('analytics')}
              className="text-xs font-medium text-[#60A5FA] hover:underline"
            >
              Analytics
            </button>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.weeklyProgress}>
                <XAxis dataKey="label" stroke="#6E7891" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#6E7891" fontSize={11} tickLine={false} axisLine={false} width={34} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#131620',
                    borderColor: '#2A3147',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#fff',
                  }}
                />
                <Bar dataKey="studyMinutes" name="Minutes" fill="#7C5CFC" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Bottom Grid: Subject Progress, Upcoming Revisions, Upcoming Exams */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Subject-wise Progress</h2>
            <button onClick={() => setSection('subjects')} className="text-xs text-[#A78BFA] hover:underline">
              All
            </button>
          </div>
          {summary.subjectProgress.length === 0 ? (
            <p className="text-xs text-[#7E879F]">No subjects created yet.</p>
          ) : (
            <div className="space-y-3.5">
              {summary.subjectProgress.map((sub) => (
                <button
                  key={sub.id}
                  onClick={() => setSection('subjects', sub.id)}
                  className="block w-full text-left hover:opacity-90"
                >
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#E6E8F0]">{sub.name}</span>
                    <span className="text-[#8C95AD] tabular-nums">
                      {sub.completedTopics}/{sub.totalTopics} ({sub.progressPercent}%)
                    </span>
                  </div>
                  <ProgressBar percent={sub.progressPercent} color={sub.color} />
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Upcoming Revisions</h2>
            <button onClick={() => setSection('revisions')} className="text-xs text-[#A78BFA] hover:underline">
              Revision Center
            </button>
          </div>
          {summary.upcomingRevisions.length === 0 ? (
            <p className="text-xs text-[#7E879F]">
              Complete any topic to automatically generate +3d, +7d, and +30d revisions.
            </p>
          ) : (
            <div className="space-y-2">
              {summary.upcomingRevisions.slice(0, 5).map((rev) => (
                <div
                  key={rev.id}
                  className="flex items-center justify-between rounded-lg border border-[#23293B] bg-[#0F121A] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-white">{rev.topicTitle}</div>
                    <div className="text-[#7E879F]">
                      {rev.subjectName} · Rev #{rev.revisionNumber}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 font-medium tabular-nums ${
                      rev.bucket === 'overdue'
                        ? 'bg-rose-500/20 text-rose-300'
                        : rev.bucket === 'due_today'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-[#1D2233] text-[#9BA4BA]'
                    }`}
                  >
                    {rev.bucket === 'overdue' ? `${rev.daysOverdue}d overdue` : rev.scheduledDate}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Upcoming Exams</h2>
            <button onClick={() => setSection('exams')} className="text-xs text-[#60A5FA] hover:underline">
              Exam Planner
            </button>
          </div>
          {summary.upcomingExams.length === 0 ? (
            <p className="text-xs text-[#7E879F]">No upcoming exams scheduled.</p>
          ) : (
            <div className="space-y-2.5">
              {summary.upcomingExams.map((exam) => (
                <div
                  key={exam.id}
                  className="flex items-center justify-between rounded-lg border border-[#23293B] bg-[#0F121A] px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GraduationCap className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">{exam.examName}</div>
                      <div className="text-[11px] text-[#7E879F]">
                        {exam.subjectName} · Readiness {exam.readinessPercent}%
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-[#3B82F6]/30 bg-[#3B82F6]/15 px-2 py-1 text-xs font-semibold text-[#93C5FD] tabular-nums">
                    {exam.daysRemaining === 0 ? 'Today' : `${exam.daysRemaining}d`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
