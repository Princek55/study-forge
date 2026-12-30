import { useEffect, useState } from 'react';
import { AlertCircle, CalendarCheck, GraduationCap, Plus, Trash2 } from 'lucide-react';
import type { ExamItem, ExamPrepSlot, ExamPrioritizedTopic, SubjectWithStats } from '@shared/types';
import { Card, EmptyState, PriorityBadge, ProgressBar } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

export function ExamPlannerPage() {
  const { dataVersion, bumpDataVersion, pushToast } = useAppStore();
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectWithStats[]>([]);
  const [prioritized, setPrioritized] = useState<ExamPrioritizedTopic[]>([]);
  const [prepPlan, setPrepPlan] = useState<{ examName: string; slots: ExamPrepSlot[] } | null>(null);

  const [subjectId, setSubjectId] = useState<number | ''>('');
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    void window.studyforge.listExams().then(setExams);
    void window.studyforge.listSubjects().then((list) => {
      setSubjects(list);
      if (!subjectId && list.length > 0) setSubjectId(list[0].id);
    });
    void window.studyforge.getExamPrioritizedTopics().then(setPrioritized);
  }, [dataVersion]);

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectId || !examName.trim() || !examDate) return;
    try {
      await window.studyforge.upsertExam({
        subjectId: Number(subjectId),
        examName: examName.trim(),
        examDate,
        notes: notes.trim(),
      });
      setExamName('');
      setExamDate('');
      setNotes('');
      bumpDataVersion();
      pushToast('success', 'Exam added to countdown planner.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save exam');
    }
  };

  const handleGeneratePrepPlan = async (exam: ExamItem) => {
    const slots = await window.studyforge.generateExamPrepPlan(exam.id);
    setPrepPlan({ examName: exam.examName, slots });
  };

  const handleApplyPrepToPlanner = async () => {
    if (!prepPlan || prepPlan.slots.length === 0) return;
    await window.studyforge.applyRecoveryPlan(
      prepPlan.slots.map((s) => ({
        topicId: s.topicId,
        scheduledDate: s.date,
        plannedMinutes: s.estimatedMinutes,
      }))
    );
    bumpDataVersion();
    pushToast('success', `Applied ${prepPlan.slots.length} pre-exam slots to Weekly Planner.`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Exam Planner &amp; Countdowns</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Track upcoming exams, highlight incomplete preparation, prioritize topics, and generate pre-exam revision plans
        </p>
      </div>

      {/* Add Exam Form */}
      <Card className="p-4">
        <form onSubmit={handleAddExam} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <select
            required
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value ? Number(e.target.value) : '')}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] md:col-span-3"
          >
            <option value="">Select subject...</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            required
            value={examName}
            onChange={(e) => setExamName(e.target.value)}
            placeholder="Exam name (e.g., Midterm, Gate Mock 1)"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] md:col-span-4"
          />
          <input
            required
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] md:col-span-3"
          />
          <button
            type="submit"
            disabled={!subjectId}
            className="flex items-center justify-center gap-1 rounded-lg bg-[#0284C7] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0369A1] disabled:opacity-40 md:col-span-2"
          >
            <Plus className="h-4 w-4" /> Add Exam
          </button>
        </form>
      </Card>

      {/* Exams Grid */}
      {exams.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="h-5 w-5" />}
          title="No exams scheduled"
          description="Add an exam date above to track countdowns, readiness percentage, and automatically prioritize topics."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {exams.map((exam) => (
            <Card
              key={exam.id}
              className={exam.needsAttention ? 'border-amber-500/35' : ''}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: exam.subjectColor }}
                    />
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">{exam.examName}</h3>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {exam.subjectName} · {exam.examDate}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
                      exam.daysRemaining < 0
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                        : exam.daysRemaining <= 7
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                        : 'bg-[#0284C7]/15 text-[#0284C7] border border-[#0284C7]/30'
                    }`}
                  >
                    {exam.daysRemaining < 0
                      ? 'Completed'
                      : exam.daysRemaining === 0
                      ? 'Exam Today'
                      : `${exam.daysRemaining} days left`}
                  </span>
                  <button
                    onClick={async () => {
                      await window.studyforge.deleteExam(exam.id);
                      bumpDataVersion();
                    }}
                    className="rounded p-1 text-[var(--text-muted)] hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-[var(--text-muted)]">
                    Preparation Readiness ({exam.completedTopicsCount}/{exam.totalTopicsCount} topics)
                  </span>
                  <span className="font-semibold text-[var(--text-primary)] tabular-nums">{exam.readinessPercent}%</span>
                </div>
                <ProgressBar percent={exam.readinessPercent} color={exam.subjectColor} />
              </div>

              {exam.needsAttention && (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>
                    Incomplete preparation: {exam.incompleteTopicsCount} pending topic(s),{' '}
                    {exam.overdueRevisionsCount} overdue revision(s).
                  </span>
                </div>
              )}

              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => handleGeneratePrepPlan(exam)}
                  className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[#0369A1] hover:border-[#0284C7]"
                >
                  <CalendarCheck className="h-3.5 w-3.5" /> Generate Pre-Exam Revision Plan
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pre-exam generated revision plan */}
      {prepPlan && (
        <Card className="border-[#0284C7]/40">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Pre-Exam Schedule: {prepPlan.examName}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Covers incomplete syllabus topics first, followed by completed-topic refresher revisions
              </p>
            </div>
            <div className="flex gap-2">
              {prepPlan.slots.length > 0 && (
                <button
                  onClick={handleApplyPrepToPlanner}
                  className="rounded-lg bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Add Slots to Weekly Planner
                </button>
              )}
              <button
                onClick={() => setPrepPlan(null)}
                className="rounded px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Close
              </button>
            </div>
          </div>

          {prepPlan.slots.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No topics exist for this exam&apos;s subject yet.</p>
          ) : (
            <div className="space-y-1.5">
              {prepPlan.slots.map((slot, idx) => (
                <div
                  key={`${slot.topicId}-${idx}`}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-medium text-[var(--text-primary)]">{slot.topicTitle}</span>
                    <span className="ml-2 rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] uppercase text-[#0284C7]">
                      {slot.actionType}
                    </span>
                  </div>
                  <div className="text-[var(--text-muted)] tabular-nums">
                    {slot.date} · {slot.estimatedMinutes}m
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Prioritized Topics by Exam Proximity */}
      {prioritized.length > 0 && (
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Topics Prioritized by Upcoming Exams
          </h2>
          <div className="space-y-2">
            {prioritized.slice(0, 10).map((item) => (
              <div
                key={item.topic.id}
                className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{item.topic.title}</span>
                    <PriorityBadge priority={item.topic.priority} />
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.reason}</div>
                </div>
                <span className="rounded bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-[11px] text-[#0369A1]">
                  Score {item.urgencyScore}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
