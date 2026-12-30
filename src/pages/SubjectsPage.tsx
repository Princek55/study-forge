import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Edit3,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type { SubjectWithStats, Topic, TopicPriority } from '@shared/types';
import { formatMinutesReadable, toLocalDateString } from '@shared/dateUtils';
import {
  Card,
  EmptyState,
  PriorityBadge,
  ProgressBar,
  StatusBadge,
} from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

const SUBJECT_COLORS = ['#0284C7', '#0284C7', '#10B981', '#F59E0B', '#EC4899', '#06B6D4'];

export function SubjectsPage() {
  const {
    selectedSubjectId,
    setSection,
    setActiveTimer,
    bumpDataVersion,
    dataVersion,
    pushToast,
  } = useAppStore();

  const [subjects, setSubjects] = useState<SubjectWithStats[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [activeId, setActiveId] = useState<number | null>(selectedSubjectId);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'completed' | 'overdue'>('all');

  // Subject modal state
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectWithStats | null>(null);
  const [subName, setSubName] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [subColor, setSubColor] = useState('#0284C7');
  const [subTargetHours, setSubTargetHours] = useState(5);

  // Topic modal state
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [topTitle, setTopTitle] = useState('');
  const [topDesc, setTopDesc] = useState('');
  const [topPriority, setTopPriority] = useState<TopicPriority>('medium');
  const [topEstMinutes, setTopEstMinutes] = useState(45);
  const [topDeadline, setTopDeadline] = useState('');
  const [topPlanned, setTopPlanned] = useState('');

  // Custom timer duration prompt
  const [timerTopic, setTimerTopic] = useState<Topic | null>(null);
  const [timerDuration, setTimerDuration] = useState(45);

  useEffect(() => {
    void window.studyforge.listSubjects().then((list) => {
      setSubjects(list);
      if (selectedSubjectId && list.some((s) => s.id === selectedSubjectId)) {
        setActiveId(selectedSubjectId);
      } else if (!activeId && list.length > 0) {
        setActiveId(list[0].id);
      } else if (activeId && !list.some((s) => s.id === activeId)) {
        setActiveId(list[0]?.id ?? null);
      }
    });
  }, [dataVersion, selectedSubjectId]);

  useEffect(() => {
    if (activeId === null) {
      setTopics([]);
      return;
    }
    void window.studyforge.listTopics({ subjectId: activeId }).then(setTopics);
  }, [activeId, dataVersion]);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === activeId) ?? null,
    [subjects, activeId]
  );

  const filteredTopics = useMemo(() => {
    return topics.filter((t) => {
      if (filterStatus === 'pending') return t.status !== 'completed';
      if (filterStatus === 'completed') return t.status === 'completed';
      if (filterStatus === 'overdue') return Boolean(t.isOverdue);
      return true;
    });
  }, [topics, filterStatus]);

  const openNewSubject = () => {
    setEditingSubject(null);
    setSubName('');
    setSubDesc('');
    setSubColor(SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length]);
    setSubTargetHours(5);
    setSubjectModalOpen(true);
  };

  const openEditSubject = (sub: SubjectWithStats) => {
    setEditingSubject(sub);
    setSubName(sub.name);
    setSubDesc(sub.description);
    setSubColor(sub.color);
    setSubTargetHours(Math.max(1, Math.round(sub.targetWeeklyMinutes / 60)));
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim()) return;
    try {
      const saved = await window.studyforge.upsertSubject({
        id: editingSubject?.id,
        name: subName.trim(),
        description: subDesc.trim(),
        color: subColor,
        icon: 'BookOpen',
        targetWeeklyMinutes: Math.max(30, subTargetHours * 60),
      });
      setSubjectModalOpen(false);
      setActiveId(saved.id);
      bumpDataVersion();
      pushToast('success', editingSubject ? 'Subject updated.' : 'Subject created.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save subject');
    }
  };

  const handleDeleteSubject = async (id: number) => {
    await window.studyforge.deleteSubject(id);
    if (activeId === id) setActiveId(null);
    bumpDataVersion();
    pushToast('info', 'Subject deleted.');
  };

  const openNewTopic = () => {
    setEditingTopic(null);
    setTopTitle('');
    setTopDesc('');
    setTopPriority('medium');
    setTopEstMinutes(45);
    setTopDeadline('');
    setTopPlanned(toLocalDateString());
    setTopicModalOpen(true);
  };

  const openEditTopic = (t: Topic) => {
    setEditingTopic(t);
    setTopTitle(t.title);
    setTopDesc(t.description);
    setTopPriority(t.priority);
    setTopEstMinutes(t.estimatedMinutes);
    setTopDeadline(t.deadlineDate ?? '');
    setTopPlanned(t.plannedDate ?? '');
    setTopicModalOpen(true);
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !topTitle.trim()) return;
    try {
      await window.studyforge.upsertTopic({
        id: editingTopic?.id,
        subjectId: activeId,
        title: topTitle.trim(),
        description: topDesc.trim(),
        priority: topPriority,
        status: editingTopic?.status ?? 'pending',
        estimatedMinutes: Math.max(5, topEstMinutes),
        deadlineDate: topDeadline.trim() || null,
        plannedDate: topPlanned.trim() || null,
      });
      setTopicModalOpen(false);
      bumpDataVersion();
      pushToast('success', editingTopic ? 'Topic updated.' : 'Topic added.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save topic');
    }
  };

  const handleCompleteTopic = async (topicId: number) => {
    const revs = await window.studyforge.completeTopic(topicId);
    bumpDataVersion();
    pushToast('success', `Marked completed! Scheduled ${revs.length} spaced-repetition milestones.`);
  };

  const handleDeleteTopic = async (topicId: number) => {
    await window.studyforge.deleteTopic(topicId);
    bumpDataVersion();
    pushToast('info', 'Topic deleted.');
  };

  const moveTopic = async (index: number, delta: -1 | 1) => {
    if (!activeId) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= topics.length) return;
    const copy = [...topics];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    setTopics(copy);
    await window.studyforge.reorderTopics(
      activeId,
      copy.map((t) => t.id)
    );
  };

  const handleConfirmStartTimer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timerTopic) return;
    try {
      const state = await window.studyforge.startTimer({
        topicId: timerTopic.id,
        mode: 'topic',
        durationMinutes: Math.max(1, timerDuration),
      });
      setActiveTimer(state);
      setTimerTopic(null);
      bumpDataVersion();
      pushToast('info', `Countdown timer started (${timerDuration}m) for "${timerTopic.title}".`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to start timer');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">My Subjects</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Unlimited subjects with dedicated workspaces, topic deadlines, priorities, and timers
          </p>
        </div>
        <button
          onClick={openNewSubject}
          className="flex items-center gap-1.5 rounded-lg bg-[#0284C7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0369A1]"
        >
          <Plus className="h-4 w-4" /> New Subject
        </button>
      </div>

      {subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No subjects yet"
          description="Create your first subject (e.g., Data Structures, Organic Chemistry, Constitutional Law) to organize topics and deadlines."
          action={
            <button
              onClick={openNewSubject}
              className="rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white"
            >
              Create First Subject
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Subjects List */}
          <div className="space-y-2.5 lg:col-span-4">
            {subjects.map((sub) => {
              const selected = sub.id === activeId;
              return (
                <div
                  key={sub.id}
                  onClick={() => setActiveId(sub.id)}
                  className={`cursor-pointer rounded-xl border p-4 transition ${
                    selected
                      ? 'border-[#0284C7]/50 bg-[var(--bg-elevated)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: sub.color }}
                      />
                      <span className="text-sm font-semibold text-[var(--text-primary)]">{sub.name}</span>
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => openEditSubject(sub)}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                        title="Edit subject"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteSubject(sub.id)}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-rose-400"
                        title="Delete subject"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span>
                        {sub.completedTopics}/{sub.totalTopics} topics
                      </span>
                      <span>{sub.progressPercent}%</span>
                    </div>
                    <ProgressBar percent={sub.progressPercent} color={sub.color} heightClass="h-1.5" />
                  </div>

                  {(sub.overdueTopics > 0 || sub.overdueRevisions > 0) && (
                    <div className="mt-2.5 flex gap-2 text-[11px]">
                      {sub.overdueTopics > 0 && (
                        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300">
                          {sub.overdueTopics} overdue topic{sub.overdueTopics > 1 ? 's' : ''}
                        </span>
                      )}
                      {sub.overdueRevisions > 0 && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                          {sub.overdueRevisions} overdue rev
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Dedicated Subject Dashboard Section */}
          <div className="space-y-4 lg:col-span-8">
            {activeSubject && (
              <>
                <Card>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: activeSubject.color }}
                        />
                        <h2 className="text-lg font-semibold text-[var(--text-primary)]">{activeSubject.name}</h2>
                      </div>
                      {activeSubject.description && (
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{activeSubject.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setSection('ai', activeSubject.id)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[#0369A1] hover:border-[#0284C7]"
                      >
                        Ask AI about Subject
                      </button>
                      <button
                        onClick={openNewTopic}
                        className="flex items-center gap-1 rounded-lg bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6085D8]"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Topic
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Completion</div>
                      <div className="mt-1 text-base font-semibold text-[var(--text-primary)] tabular-nums">
                        {activeSubject.progressPercent}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Est. vs Actual</div>
                      <div className="mt-1 text-base font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatMinutesReadable(activeSubject.actualMinutes)} /{' '}
                        {formatMinutesReadable(activeSubject.estimatedMinutes)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Pending / Overdue</div>
                      <div className="mt-1 text-base font-semibold text-[var(--text-primary)] tabular-nums">
                        {activeSubject.pendingTopics} /{' '}
                        <span className={activeSubject.overdueTopics > 0 ? 'text-rose-400' : ''}>
                          {activeSubject.overdueTopics}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Weekly Target</div>
                      <div className="mt-1 text-base font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatMinutesReadable(activeSubject.targetWeeklyMinutes)}
                      </div>
                    </div>
                  </div>
                </Card>

                <Card>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">Topics ({filteredTopics.length})</h3>
                    <div className="flex gap-1.5">
                      {(['all', 'pending', 'overdue', 'completed'] as const).map((tab) => (
                        <button
                          key={tab}
                          onClick={() => setFilterStatus(tab)}
                          className={`rounded-md px-2.5 py-1 text-xs capitalize transition ${
                            filterStatus === tab
                              ? 'bg-[#E0F2FE] text-[#0369A1] dark:bg-[#0284C7]/25 dark:text-[#7DD3FC] border border-[#0284C7]/35'
                              : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredTopics.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                      No topics match this filter. Click &ldquo;Add Topic&rdquo; to add study units.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {filteredTopics.map((topic, idx) => (
                        <div
                          key={topic.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-[var(--text-primary)]">{topic.title}</span>
                              <PriorityBadge priority={topic.priority} />
                              <StatusBadge status={topic.status} isOverdue={topic.isOverdue} />
                            </div>
                            {topic.description && (
                              <p className="mt-1 line-clamp-1 text-xs text-[var(--text-muted)]">{topic.description}</p>
                            )}
                            <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-[var(--text-muted)] tabular-nums">
                              <span>Est: {topic.estimatedMinutes}m</span>
                              <span>Actual: {topic.actualMinutes}m</span>
                              {topic.plannedDate && <span>Planned: {topic.plannedDate}</span>}
                              {topic.deadlineDate && (
                                <span className={topic.isOverdue ? 'text-rose-400' : ''}>
                                  Deadline: {topic.deadlineDate}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {topic.status !== 'completed' && (
                              <>
                                <button
                                  onClick={() => {
                                    setTimerTopic(topic);
                                    setTimerDuration(topic.estimatedMinutes);
                                  }}
                                  className="flex items-center gap-1 rounded-md border border-[#0284C7]/40 bg-[#0284C7]/15 px-2.5 py-1.5 text-xs font-medium text-[#0369A1] hover:bg-[#0284C7]/25"
                                >
                                  <Play className="h-3 w-3" /> Timer
                                </button>
                                <button
                                  onClick={() => handleCompleteTopic(topic.id)}
                                  className="flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                                >
                                  <CheckCircle2 className="h-3 w-3" /> Complete
                                </button>
                              </>
                            )}
                            {filterStatus === 'all' && (
                              <>
                                <button
                                  onClick={() => moveTopic(idx, -1)}
                                  disabled={idx === 0}
                                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-30"
                                  title="Move up"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => moveTopic(idx, 1)}
                                  disabled={idx === filteredTopics.length - 1}
                                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-30"
                                  title="Move down"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => openEditTopic(topic)}
                              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                              title="Edit topic"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteTopic(topic.id)}
                              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-rose-400"
                              title="Delete topic"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      {/* Subject Modal */}
      {subjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={handleSaveSubject}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {editingSubject ? 'Edit Subject' : 'Create Subject'}
            </h3>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Subject Name</label>
              <input
                required
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                placeholder="e.g., Operating Systems"
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[#0284C7] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Description</label>
              <textarea
                rows={2}
                value={subDesc}
                onChange={(e) => setSubDesc(e.target.value)}
                placeholder="Optional syllabus notes or goal..."
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[#0284C7] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <label className="block text-xs text-[var(--text-muted)]">Accent Color</label>
                <div className="mt-1.5 flex gap-2">
                  {SUBJECT_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setSubColor(c)}
                      className={`h-6 w-6 rounded-full border-2 ${
                        subColor === c ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)]">Weekly Target (hrs)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={subTargetHours}
                  onChange={(e) => setSubTargetHours(Math.max(1, Number(e.target.value)))}
                  className="mt-1 w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubjectModalOpen(false)}
                className="rounded-lg px-3.5 py-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0369A1]"
              >
                Save Subject
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Topic Modal */}
      {topicModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={handleSaveTopic}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {editingTopic ? 'Edit Topic' : 'Add Topic'}
            </h3>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Topic Title</label>
              <input
                required
                value={topTitle}
                onChange={(e) => setTopTitle(e.target.value)}
                placeholder="e.g., Virtual Memory & Page Replacement"
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[#0284C7] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Notes / Subtopics</label>
              <textarea
                rows={2}
                value={topDesc}
                onChange={(e) => setTopDesc(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[#0284C7] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--text-muted)]">Priority</label>
                <select
                  value={topPriority}
                  onChange={(e) => setTopPriority(e.target.value as TopicPriority)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)]">Estimated Time (min)</label>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={topEstMinutes}
                  onChange={(e) => setTopEstMinutes(Math.max(5, Number(e.target.value)))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)]">Planned Study Date</label>
                <input
                  type="date"
                  value={topPlanned}
                  onChange={(e) => setTopPlanned(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)]">Custom Deadline</label>
                <input
                  type="date"
                  value={topDeadline}
                  onChange={(e) => setTopDeadline(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTopicModalOpen(false)}
                className="rounded-lg px-3.5 py-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0369A1]"
              >
                Save Topic
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Individual Topic Timer Launch Modal */}
      {timerTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={handleConfirmStartTimer}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Start Smart Study Timer</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Topic: <span className="font-medium text-[var(--text-primary)]">{timerTopic.title}</span>
            </p>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Expected Completion Duration (minutes)</label>
              <input
                type="number"
                min={1}
                max={600}
                value={timerDuration}
                onChange={(e) => setTimerDuration(Math.max(1, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTimerTopic(null)}
                className="rounded-lg px-3.5 py-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0369A1]"
              >
                Start Countdown
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
