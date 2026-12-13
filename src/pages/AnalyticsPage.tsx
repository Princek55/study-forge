import { useEffect, useMemo, useState } from 'react';
import { Calendar, Flame, Sparkles, TrendingUp } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardSummary, DayInspectorDetail, HeatmapDay, WeeklyReport } from '@shared/types';
import { formatMinutesReadable, toLocalDateString } from '@shared/dateUtils';
import { Card, SimpleMarkdown, StatCard } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

const HEATMAP_COLORS: Record<HeatmapDay['level'], string> = {
  0: 'bg-[#171B26] border-[#22283A]',
  1: 'bg-[#2B235A] border-[#3C307E]',
  2: 'bg-[#4C359B] border-[#6145C2]',
  3: 'bg-[#6D4AF0] border-[#8364FA]',
  4: 'bg-[#3B82F6] border-[#60A5FA]',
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

  // Group heatmap into 52 columns of 7 days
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Analytics &amp; Consistency</h1>
          <p className="text-xs text-[#8C95AD]">
            Study consistency heatmap, daily inspector, monthly trends, and Weekly AI Performance Reports
          </p>
        </div>

        <button
          disabled={generatingReport}
          onClick={handleGenerateWeeklyReport}
          className="flex items-center gap-1.5 rounded-lg bg-[#7C5CFC] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6D4AF0] disabled:opacity-50"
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

      {/* GitHub-style Consistency Heatmap + Day Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Study Consistency Heatmap (364 Days)</h2>
              <p className="text-xs text-[#7E879F]">Click any day square to inspect exact sessions &amp; topics</p>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-[#7E879F]">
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
                      } ${selectedDay?.date === day.date ? 'ring-1 ring-white' : ''}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-4">
          <h2 className="text-sm font-semibold text-white">
            Day Inspector {selectedDay ? `· ${selectedDay.date}` : ''}
          </h2>
          {!selectedDay ? (
            <p className="mt-3 text-xs text-[#7E879F]">Select a day from the heatmap.</p>
          ) : (
            <div className="mt-3 space-y-3 text-xs">
              <div className="rounded-lg border border-[#23293B] bg-[#0F121A] p-3">
                <div className="text-[#7E879F]">Total Focus</div>
                <div className="mt-0.5 text-lg font-semibold text-white tabular-nums">
                  {formatMinutesReadable(selectedDay.studyMinutes)}
                </div>
              </div>
              <div>
                <div className="mb-1 font-medium text-[#A5AFC7]">
                  Sessions ({selectedDay.sessions.length})
                </div>
                {selectedDay.sessions.length === 0 ? (
                  <p className="text-[#6F7891]">No study sessions logged.</p>
                ) : (
                  <div className="max-h-32 space-y-1.5 overflow-y-auto">
                    {selectedDay.sessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex justify-between rounded bg-[#0F121A] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="truncate text-white">
                          {s.topicTitle ?? s.sessionType.replace('_', ' ')}
                        </span>
                        <span className="shrink-0 text-[#93C5FD] tabular-nums">
                          {Math.max(1, Math.round(s.durationSeconds / 60))}m
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex justify-between border-t border-[#23293B] pt-2 text-[11px] text-[#8C95AD]">
                <span>Topics completed: {selectedDay.completedTopics.length}</span>
                <span>Revisions done: {selectedDay.completedRevisions.length}</span>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Monthly Activity */}
      <Card>
        <h2 className="mb-3 text-sm font-semibold text-white">Monthly Study Hours (Last 6 Months)</h2>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyTotals}>
              <XAxis dataKey="month" stroke="#6E7891" fontSize={11} tickLine={false} axisLine={false} />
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
              <Bar dataKey="hours" name="Study Hours" fill="#3B82F6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Weekly AI Performance Reports */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-white">Weekly AI Performance Reports</h2>
        {reports.length === 0 ? (
          <Card className="text-xs text-[#7E879F]">
            No weekly reports generated yet. Click &ldquo;Generate Weekly Report&rdquo; above to compile this week&apos;s hours, revision completion rate, quiz performance, weak areas, and next-week targets.
          </Card>
        ) : (
          reports.map((rep) => (
            <Card key={rep.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#23293B] pb-2.5">
                <div>
                  <span className="text-sm font-semibold text-white">
                    Week of {rep.weekStartDate} → {rep.weekEndDate}
                  </span>
                  <span className="ml-3 text-xs text-[#7E879F]">
                    Generated {rep.createdAt.slice(0, 10)}
                  </span>
                </div>
                <div className="flex gap-2 text-xs tabular-nums">
                  <span className="rounded bg-[#1A1F2E] px-2 py-0.5 text-[#93C5FD]">
                    {formatMinutesReadable(rep.metrics.totalStudyMinutes)}
                  </span>
                  <span className="rounded bg-[#1A1F2E] px-2 py-0.5 text-emerald-300">
                    Rev {rep.metrics.revisionCompletionRate}%
                  </span>
                  <span className="rounded bg-[#1A1F2E] px-2 py-0.5 text-[#C4B5FD]">
                    Quiz {rep.metrics.quizAccuracyPercent}%
                  </span>
                </div>
              </div>

              <SimpleMarkdown content={rep.aiSummaryMarkdown} />

              {rep.nextWeekTargets.length > 0 && (
                <div className="rounded-lg border border-[#23293B] bg-[#0F121A] p-3">
                  <div className="mb-1.5 text-xs font-semibold text-[#A78BFA]">
                    Next Week Realistic Targets
                  </div>
                  <ul className="list-inside list-disc space-y-1 text-xs text-[#D7DCE8]">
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
