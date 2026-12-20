import { useEffect, useMemo, useState } from 'react';
import { Calendar, Flame, Sparkles, TrendingUp } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardSummary, DayInspectorDetail, HeatmapDay, WeeklyReport } from '@shared/types';
import { formatMinutesReadable, toLocalDateString } from '@shared/dateUtils';
import { Card, ProgressBar, SimpleMarkdown, StatCard } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

const HEATMAP_COLORS: Record<HeatmapDay['level'], string> = {
  0: 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]',
  1: 'bg-[#7657D9]/25 border-[#7657D9]/35',
  2: 'bg-[#7657D9]/50 border-[#7657D9]/60',
  3: 'bg-[#7657D9]/80 border-[#8E72F5]',
  4: 'bg-[#7397E8] border-[#9BB6F3]',
};

export function AnalyticsPage() {
  const { dataVersion, pushToast } = useAppStore();
  const [heatmap, setHeatmap] = useState<HeatmapDay[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [selectedDay, setSelectedDay] = useState<DayInspectorDetail | null>(null);
  const [reports, setReports] = useState<WeeklyReport[]>([]);
  const [generatingReport, setGeneratingReport] = useState(false);

  useEffect(() => {
    void window.studyforge.getConsistencyHeatmap(364).then(setHeatmap);
    void window.studyforge.getDashboardSummary().then(setSummary);
    void window.studyforge.listWeeklyReports().then(setReports);
    void window.studyforge.getDayInspector(toLocalDateString()).then(setSelectedDay);
  }, [dataVersion]);

  const weeks = useMemo(() => {
    const cols: HeatmapDay[][] = [];
    for (let i = 0; i < heatmap.length; i += 7) {
      cols.push(heatmap.slice(i, i + 7));
    }
    return cols;
  }, [heatmap]);

  const monthlyTotals = useMemo(() => {
    const byMonth = new Map<string, { month: string; hours: number; topics: number }>();
    for (const d of heatmap) {
      const m = d.date.slice(0, 7);
      const entry = byMonth.get(m) ?? { month: m, hours: 0, topics: 0 };
      entry.hours += d.studyMinutes / 60;
      entry.topics += d.topicsCompleted;
      byMonth.set(m, entry);
    }
    return Array.from(byMonth.values())
      .slice(-6)
      .map((x) => ({ ...x, hours: Math.round(x.hours * 10) / 10 }));
  }, [heatmap]);

  const handleSelectDay = async (date: string) => {
    const detail = await window.studyforge.getDayInspector(date);
    setSelectedDay(detail);
  };

  const handleGenerateWeeklyReport = async () => {
    setGeneratingReport(true);
    try {
      const rep = await window.studyforge.generateWeeklyReport();
      setReports((prev) => [rep, ...prev]);
      pushToast('success', 'Weekly performance report generated.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Report generation failed');
    } finally {
      setGeneratingReport(false);
    }
  };

  return (
    <div className="animate-neural-fade-up space-y-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Analytics &amp; Consistency
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Weekly study time, daily activity, subject-wise progress, trends &amp; AI reports
          </p>
        </div>

        <button
          disabled={generatingReport}
          onClick={handleGenerateWeeklyReport}
          className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {generatingReport ? 'Generating Report...' : 'Generate Weekly Report'}
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Current Streak"
            value={`${summary.currentStreak} days`}
            icon={<Flame className="h-4 w-4" />}
            accent="amber"
          />
          <StatCard
            label="Longest Streak"
            value={`${summary.longestStreak} days`}
            icon={<TrendingUp className="h-4 w-4" />}
            accent="purple"
          />
          <StatCard
            label="All-Time Focus"
            value={formatMinutesReadable(summary.totalStudyMinutesAllTime)}
            icon={<Calendar className="h-4 w-4" />}
            accent="blue"
          />
        </div>
      )}

      {/* Heatmap + Day Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Study Consistency Heatmap (364 Days)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Click any day square to inspect exact sessions &amp; topics
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
              <span>Less</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span key={lvl} className={`h-3 w-3 rounded-xs border ${HEATMAP_COLORS[lvl]}`} />
              ))}
              <span>More</span>
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="inline-flex gap-1">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-1">
                  {week.map((day) => (
                    <button
                      key={day.date}
                      onClick={() => handleSelectDay(day.date)}
                      title={`${day.date}: ${day.studyMinutes}m studied, ${day.topicsCompleted} topics, ${day.revisionsCompleted} revisions`}
                      className={`h-3.5 w-3.5 rounded-xs border transition hover:scale-125 ${
                        HEATMAP_COLORS[day.level]
                      } ${selectedDay?.date === day.date ? 'ring-1 ring-[#7657D9]' : ''}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Day Inspector {selectedDay ? `· ${selectedDay.date}` : ''}
          </h2>
          {!selectedDay ? (
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              Select a day from the heatmap.
            </p>
          ) : (
            <div className="mt-3 space-y-3 text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                <div className="text-[var(--text-muted)]">Total Focus</div>
                <div className="mt-0.5 text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatMinutesReadable(selectedDay.studyMinutes)}
                </div>
              </div>
              <div>
                <div className="mb-1 font-medium text-[var(--text-secondary)]">
                  Sessions ({selectedDay.sessions.length})
                </div>
                {selectedDay.sessions.length === 0 ? (
                  <p className="text-[var(--text-faint)]">No study sessions logged.</p>
                ) : (
                  <div className="max-h-32 space-y-1.5 overflow-y-auto">
                    {selectedDay.sessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex justify-between rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="truncate text-[var(--text-primary)]">
                          {s.topicTitle ?? s.sessionType.replace('_', ' ')}
                        </span>
                        <span className="shrink-0 text-[#7397E8] tabular-nums">
                          {Math.max(1, Math.round(s.durationSeconds / 60))}m
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">
                <span>Topics completed: {selectedDay.completedTopics.length}</span>
                <span>Revisions done: {selectedDay.completedRevisions.length}</span>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Subject-wise progress + Monthly Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Monthly Study Hours (Last 6 Months)
          </h2>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTotals}>
                <XAxis
                  dataKey="month"
                  stroke="var(--text-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="var(--text-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={34}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                  }}
                />
                <Bar dataKey="hours" name="Study Hours" fill="#7657D9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Subject-wise Completion
          </h2>
          {!summary || summary.subjectProgress.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No subjects enrolled yet.</p>
          ) : (
            <div className="space-y-3">
              {summary.subjectProgress.map((sub) => (
                <div key={sub.id}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-primary)]">{sub.name}</span>
                    <span className="text-[var(--text-muted)] tabular-nums">
                      {sub.completedTopics}/{sub.totalTopics} ({sub.progressPercent}%)
                    </span>
                  </div>
                  <ProgressBar percent={sub.progressPercent} color={sub.color || '#7657D9'} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Weekly AI Performance Reports */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Weekly AI Performance Reports
        </h2>
        {reports.length === 0 ? (
          <Card className="text-xs text-[var(--text-muted)]">
            No weekly reports generated yet. Click &ldquo;Generate Weekly Report&rdquo; above to
            compile this week&apos;s hours, revision completion rate, quiz performance, weak areas,
            and next-week targets.
          </Card>
        ) : (
          reports.map((rep) => (
            <Card key={rep.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <div>
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    Week of {rep.weekStartDate} → {rep.weekEndDate}
                  </span>
                  <span className="ml-3 text-xs text-[var(--text-muted)]">
                    Generated {rep.createdAt.slice(0, 10)}
                  </span>
                </div>
                <div className="flex gap-2 text-xs tabular-nums">
                  <span className="rounded-md bg-[var(--bg-surface)] px-2 py-0.5 text-[#7397E8]">
                    {formatMinutesReadable(rep.metrics.totalStudyMinutes)}
                  </span>
                  <span className="rounded-md bg-[var(--bg-surface)] px-2 py-0.5 text-emerald-400">
                    Rev {rep.metrics.revisionCompletionRate}%
                  </span>
                  <span className="rounded-md bg-[var(--bg-surface)] px-2 py-0.5 text-[#8E72F5]">
                    Quiz {rep.metrics.quizAccuracyPercent}%
                  </span>
                </div>
              </div>

              <SimpleMarkdown content={rep.aiSummaryMarkdown} />

              {rep.nextWeekTargets.length > 0 && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                  <div className="mb-1.5 text-xs font-semibold text-[#8E72F5]">
                    Next Week Realistic Targets
                  </div>
                  <ul className="list-inside list-disc space-y-1 text-xs text-[var(--text-secondary)]">
                    {rep.nextWeekTargets.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
