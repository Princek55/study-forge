import { useEffect, useState } from 'react';
import { CalendarPlus, RefreshCw, Trash2, Wrench } from 'lucide-react';
import type { RecoverySuggestion, StudyPlanItem, Topic } from '@shared/types';
import { addDaysLocal, formatMinutesReadable, getWeekBoundsLocal, toLocalDateString } from '@shared/dateUtils';
import { Card, PriorityBadge, StatusBadge } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

export function WeeklyPlannerPage() {
  const { dataVersion, bumpDataVersion, pushToast } = useAppStore();
  const [weekRef, setWeekRef] = useState(toLocalDateString());
  const [plans, setPlans] = useState<StudyPlanItem[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [recoveryItems, setRecoveryItems] = useState<RecoverySuggestion[]>([]);
  const [recoveryOpen, setRecoveryOpen] = useState(false);

  const [assignTopicId, setAssignTopicId] = useState<number | ''>('');
  const [assignDate, setAssignDate] = useState(toLocalDateString());

  const { weekStart, weekEnd, days } = getWeekBoundsLocal(weekRef);

  useEffect(() => {
    void window.studyforge.listStudyPlans(weekStart, weekEnd).then(setPlans);
    void window.studyforge.listTopics({ status: 'pending' }).then(setTopics);
  }, [weekStart, weekEnd, dataVersion]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTopicId) return;
    const t = topics.find((item) => item.id === assignTopicId);
    if (!t) return;
    await window.studyforge.upsertStudyPlan({
      topicId: t.id,
      scheduledDate: assignDate,
      plannedMinutes: t.estimatedMinutes,
      notes: '',
    });
    setAssignTopicId('');
    bumpDataVersion();
    pushToast('success', `Scheduled "${t.title}" for ${assignDate}.`);
  };

  const handleLoadRecovery = async () => {
    const suggestions = await window.studyforge.generateRecoveryPlan();
    setRecoveryItems(suggestions);
    setRecoveryOpen(true);
  };

  const handleApplyRecovery = async () => {
    if (recoveryItems.length === 0) return;
    await window.studyforge.applyRecoveryPlan(
      recoveryItems.map((r) => ({
        topicId: r.topicId,
        scheduledDate: r.suggestedDate,
        plannedMinutes: r.plannedMinutes,
      }))
    );
    setRecoveryOpen(false);
    bumpDataVersion();
    pushToast('success', `Rescheduled ${recoveryItems.length} missed topic(s) cleanly.`);
  };

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Weekly Planner</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {weekStart} to {weekEnd}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setWeekRef(addDaysLocal(weekRef, -7))}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            ← Prev Week
          </button>
          <button
            onClick={() => setWeekRef(toLocalDateString())}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[#0284C7]"
          >
            This Week
          </button>
          <button
            onClick={() => setWeekRef(addDaysLocal(weekRef, 7))}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            Next Week →
          </button>
          <button
            onClick={handleLoadRecovery}
            className="flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
          >
            <Wrench className="h-3.5 w-3.5" /> Missed-Topic Recovery
          </button>
        </div>
      </div>

      {/* Quick schedule form */}
      <Card className="p-4">
        <form onSubmit={handleAssign} className="flex flex-wrap items-center gap-3">
          <CalendarPlus className="h-4 w-4 text-[#0369A1]" />
          <select
            value={assignTopicId}
            onChange={(e) => setAssignTopicId(e.target.value ? Number(e.target.value) : '')}
            className="min-w-64 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="">Select pending topic to plan...</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.subjectName} — {t.title} ({t.estimatedMinutes}m)
              </option>
            ))}
          </select>
          <input
            type="date"
            value={assignDate}
            onChange={(e) => setAssignDate(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <button
            type="submit"
            disabled={!assignTopicId}
            className="rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            Add to Plan
          </button>
        </form>
      </Card>

      {/* Missed-Topic Recovery Drawer */}
      {recoveryOpen && (
        <Card className="border-amber-500/35 bg-[var(--bg-surface)]">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-amber-300">Missed-Topic Recovery Planner</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Balances overdue or missed topics into upcoming days within your daily study capacity
              </p>
            </div>
            <div className="flex items-center gap-2">
              {recoveryItems.length > 0 && (
                <button
                  onClick={handleApplyRecovery}
                  className="flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-black hover:bg-amber-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Apply Recovery Plan
                </button>
              )}
              <button
                onClick={() => setRecoveryOpen(false)}
                className="rounded px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Close
              </button>
            </div>
          </div>

          {recoveryItems.length === 0 ? (
            <p className="text-xs text-emerald-300">No missed or overdue topics detected. You are on schedule!</p>
          ) : (
            <div className="space-y-2">
              {recoveryItems.map((item) => (
                <div
                  key={item.topicId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[var(--text-primary)]">{item.topicTitle}</span>{' '}
                    <span className="text-[var(--text-muted)]">({item.subjectName})</span>
                    <div className="text-[11px] text-amber-300/80">{item.reason}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <PriorityBadge priority={item.priority} />
                    <span className="rounded bg-[var(--bg-elevated)] px-2 py-1 font-medium text-[#0284C7]">
                      Suggested: {item.suggestedDate} ({item.plannedMinutes}m)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 7-Day Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {days.map((dateStr, idx) => {
          const dayPlans = plans.filter((p) => p.scheduledDate === dateStr);
          const totalMins = dayPlans.reduce((acc, p) => acc + p.plannedMinutes, 0);
          const isToday = dateStr === toLocalDateString();

          return (
            <Card
              key={dateStr}
              className={`p-4 ${isToday ? 'border-[#0284C7]/50 bg-[var(--bg-card)]' : ''}`}
            >
              <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    {dayNames[idx]} {isToday ? '· Today' : ''}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">{dateStr}</div>
                </div>
                <span className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[#0284C7] tabular-nums">
                  {formatMinutesReadable(totalMins)}
                </span>
              </div>

              {dayPlans.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--text-faint)]">No topics planned</p>
              ) : (
                <div className="space-y-2">
                  {dayPlans.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium text-[var(--text-primary)]">{p.topicTitle}</span>
                        <button
                          onClick={async () => {
                            await window.studyforge.deleteStudyPlan(p.id);
                            bumpDataVersion();
                          }}
                          className="text-[var(--text-faint)] hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>{p.subjectName}</span>
                        <span>{p.plannedMinutes}m</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <StatusBadge status={p.topicStatus} />
                        {p.status === 'missed' && p.topicStatus !== 'completed' && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                            Missed
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
