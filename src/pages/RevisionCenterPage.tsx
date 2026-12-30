import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, RotateCcw } from 'lucide-react';
import type { RevisionItem } from '@shared/types';
import { addDaysLocal, toLocalDateString } from '@shared/dateUtils';
import { Card, EmptyState } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

export function RevisionCenterPage() {
  const { dataVersion, bumpDataVersion, setRevisionBadges, pushToast } = useAppStore();
  const [revisions, setRevisions] = useState<RevisionItem[]>([]);
  const [activeTab, setActiveTab] = useState<'all_due' | 'overdue' | 'due_today' | 'upcoming' | 'completed'>('all_due');
  const [rescheduleTarget, setRescheduleTarget] = useState<RevisionItem | null>(null);
  const [newDate, setNewDate] = useState(toLocalDateString());

  useEffect(() => {
    void window.studyforge.listRevisions().then((list) => {
      setRevisions(list);
      const overdue = list.filter((r) => r.bucket === 'overdue').length;
      const dueToday = list.filter((r) => r.bucket === 'due_today').length;
      setRevisionBadges(overdue, dueToday);
    });
  }, [dataVersion, setRevisionBadges]);

  const counts = useMemo(() => {
    return {
      overdue: revisions.filter((r) => r.bucket === 'overdue').length,
      due_today: revisions.filter((r) => r.bucket === 'due_today').length,
      upcoming: revisions.filter((r) => r.bucket === 'upcoming').length,
      completed: revisions.filter((r) => r.bucket === 'completed').length,
    };
  }, [revisions]);

  const filtered = useMemo(() => {
    return revisions.filter((r) => {
      if (activeTab === 'all_due') return r.bucket === 'overdue' || r.bucket === 'due_today';
      return r.bucket === activeTab;
    });
  }, [revisions, activeTab]);

  const handleComplete = async (rev: RevisionItem) => {
    await window.studyforge.completeRevision(rev.id);
    bumpDataVersion();
    pushToast('success', `Revision #${rev.revisionNumber} completed for "${rev.topicTitle}".`);
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    await window.studyforge.rescheduleRevision(rescheduleTarget.id, newDate, true);
    setRescheduleTarget(null);
    bumpDataVersion();
    pushToast('info', `Revision rescheduled to ${newDate}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Revision Center</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Spaced Repetition Engine (+3d → +7d → +30d) · Overdue revisions are always surfaced and never skipped
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-300 tabular-nums">
            Overdue: {counts.overdue}
          </span>
          <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-300 tabular-nums">
            Due Today: {counts.due_today}
          </span>
          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-[var(--text-secondary)] tabular-nums">
            Upcoming: {counts.upcoming}
          </span>
        </div>
      </div>

      {counts.overdue > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>
            You have <strong>{counts.overdue} overdue revision{counts.overdue > 1 ? 's' : ''}</strong>.
            Complete them or explicitly reschedule them to keep your memory curve accurate.
          </span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all_due', label: `Needs Attention (${counts.overdue + counts.due_today})` },
            { id: 'overdue', label: `Overdue (${counts.overdue})` },
            { id: 'due_today', label: `Due Today (${counts.due_today})` },
            { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
            { id: 'completed', label: `Completed (${counts.completed})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              activeTab === tab.id
                ? 'border-[#0284C7]/45 bg-[#E0F2FE] text-[#0C4A6E] dark:bg-[#0284C7]/25 dark:text-[#F0F7FF]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<RotateCcw className="h-5 w-5" />}
          title="No revisions in this view"
          description="When you complete a topic, Revision 1 (+3 days), Revision 2 (+7 days), and Revision 3 (+30 days) are automatically scheduled here."
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((rev) => (
            <Card key={rev.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: rev.subjectColor }}
                    />
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{rev.topicTitle}</span>
                    <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[#0369A1]">
                      Revision #{rev.revisionNumber}
                    </span>
                    {rev.source === 'quiz_recommendation' && (
                      <span className="rounded border border-[#0284C7]/30 bg-[#0284C7]/15 px-2 py-0.5 text-[10px] text-[#0284C7]">
                        Active Recall Recommended
                      </span>
                    )}
                    {rev.bucket === 'overdue' && (
                      <span className="rounded border border-rose-500/35 bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                        {rev.daysOverdue} day{rev.daysOverdue > 1 ? 's' : ''} overdue
                      </span>
                    )}
                    {rev.bucket === 'due_today' && (
                      <span className="rounded border border-amber-500/35 bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                        Due Today
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-[var(--text-muted)]">
                    <span>{rev.subjectName}</span>
                    <span>Scheduled: {rev.scheduledDate}</span>
                    {rev.rescheduledCount > 0 && (
                      <span>
                        Rescheduled {rev.rescheduledCount}x (originally {rev.originalScheduledDate})
                      </span>
                    )}
                    {rev.completedAt && <span>Completed: {rev.completedAt.slice(0, 10)}</span>}
                  </div>
                </div>

                {rev.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setRescheduleTarget(rev);
                        setNewDate(addDaysLocal(toLocalDateString(), 1));
                      }}
                      className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                    >
                      <Calendar className="h-3.5 w-3.5 text-[#0284C7]" /> Reschedule
                    </button>
                    <button
                      onClick={() => handleComplete(rev)}
                      className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Completed
                    </button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={handleReschedule}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Reschedule Missed Revision</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {rescheduleTarget.topicTitle} (Rev #{rescheduleTarget.revisionNumber})
            </p>
            <div className="flex gap-2">
              {[
                { label: 'Today', days: 0 },
                { label: 'Tomorrow', days: 1 },
                { label: '+3 Days', days: 3 },
              ].map((opt) => (
                <button
                  type="button"
                  key={opt.label}
                  onClick={() => setNewDate(addDaysLocal(toLocalDateString(), opt.days))}
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 text-xs text-[var(--text-primary)] hover:border-[#0284C7]"
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">New Revision Date</label>
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Subsequent pending spaced revisions (+7d / +30d) will adjust automatically to preserve spacing.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-lg px-3 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0284C7] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Save Schedule
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
