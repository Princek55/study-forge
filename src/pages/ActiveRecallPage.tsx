import { useEffect, useState } from 'react';
import { BrainCircuit, CheckCircle2, Play, RotateCcw, XCircle } from 'lucide-react';
import type { ExplanationLanguage, QuizSession, Topic } from '@shared/types';
import { Card, EmptyState } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

export function ActiveRecallPage() {
  const { settings, dataVersion, bumpDataVersion, pushToast } = useAppStore();

  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopicIds, setSelectedTopicIds] = useState<number[]>([]);
  const [questionCount, setQuestionCount] = useState(5);
  const [includeMcq, setIncludeMcq] = useState(true);
  const [includeShortAnswer, setIncludeShortAnswer] = useState(true);
  const [language, setLanguage] = useState<ExplanationLanguage>(
    settings?.defaultLanguage ?? 'english'
  );

  const [sessions, setSessions] = useState<QuizSession[]>([]);
  const [activeSession, setActiveSession] = useState<QuizSession | null>(null);
  const [draftAnswers, setDraftAnswers] = useState<Record<number, string>>({});
  const [generating, setGenerating] = useState(false);
  const [submittingQId, setSubmittingQId] = useState<number | null>(null);

  useEffect(() => {
    void window.studyforge.listTopics().then(setTopics);
    void window.studyforge.listQuizSessions().then(setSessions);
  }, [dataVersion]);

  const toggleTopic = (id: number) => {
    setSelectedTopicIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 10 ? [...prev, id] : prev
    );
  };

  const handleGenerateQuiz = async () => {
    if (selectedTopicIds.length === 0) {
      pushToast('error', 'Select at least one topic.');
      return;
    }
    setGenerating(true);
    try {
      const created = await window.studyforge.generateQuizSession({
        topicIds: selectedTopicIds,
        questionCount,
        includeMcq,
        includeShortAnswer,
        language,
      });
      setActiveSession(created);
      setDraftAnswers({});
      bumpDataVersion();
      pushToast('success', `Generated ${created.totalQuestions} Active Recall questions.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Quiz generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenSession = async (id: number) => {
    const full = await window.studyforge.getQuizSession(id);
    if (full) setActiveSession(full);
  };

  const handleSubmitAnswer = async (questionId: number) => {
    const answer = draftAnswers[questionId]?.trim();
    if (!answer) {
      pushToast('error', 'Enter or choose your answer before revealing the solution.');
      return;
    }
    setSubmittingQId(questionId);
    try {
      const res = await window.studyforge.submitQuizAnswer({
        questionId,
        userAnswer: answer,
      });
      setActiveSession(res.session);
      bumpDataVersion();
      if (res.recommendedRevisionCreated) {
        pushToast('info', 'Missed concept detected — a targeted revision was added to Revision Center.');
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Evaluation failed');
    } finally {
      setSubmittingQId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Active Recall Mode</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Answer-first self-testing (MCQs &amp; Short Answer) · Mistake explanations · Auto revision recommendations
          </p>
        </div>
        {activeSession && (
          <button
            onClick={() => setActiveSession(null)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:border-[#0284C7]"
          >
            ← New Quiz / Past Sessions
          </button>
        )}
      </div>

      {!activeSession ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="space-y-4 lg:col-span-7">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">1. Select Topics for Self-Testing</h2>
            {topics.length === 0 ? (
              <EmptyState
                icon={<BrainCircuit className="h-5 w-5" />}
                title="No topics available"
                description="Add subjects and topics in My Subjects first to generate Active Recall quizzes."
              />
            ) : (
              <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {topics.map((t) => {
                  const checked = selectedTopicIds.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs transition ${
                        checked
                          ? 'border-[#0284C7]/50 bg-[#E0F2FE] text-[#0C4A6E] dark:bg-[#0284C7]/20 dark:text-[#F0F7FF]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTopic(t.id)}
                          className="accent-[#0284C7]"
                        />
                        <span className="font-medium">{t.title}</span>
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {t.subjectName} · {t.status}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-4">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)]">Questions</label>
                <input
                  type="number"
                  min={2}
                  max={15}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Math.max(2, Math.min(15, Number(e.target.value))))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)]">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as ExplanationLanguage)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="english">English</option>
                  <option value="hinglish">Hinglish</option>
                </select>
              </div>
              <label className="flex items-center gap-2 pt-4 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={includeMcq}
                  onChange={(e) => setIncludeMcq(e.target.checked)}
                  className="accent-[#0284C7]"
                />
                MCQs
              </label>
              <label className="flex items-center gap-2 pt-4 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={includeShortAnswer}
                  onChange={(e) => setIncludeShortAnswer(e.target.checked)}
                  className="accent-[#0284C7]"
                />
                Short Answer
              </label>
            </div>

            <button
              disabled={generating || selectedTopicIds.length === 0}
              onClick={handleGenerateQuiz}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0284C7] py-2.5 text-xs font-semibold text-white hover:bg-[#0369A1] disabled:opacity-40"
            >
              <Play className="h-4 w-4" />
              {generating ? 'Generating Active Recall Quiz...' : 'Start Active Recall Quiz'}
            </button>
          </Card>

          <Card className="space-y-3 lg:col-span-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Quiz History &amp; Accuracy</h2>
            {sessions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No quiz attempts recorded yet.</p>
            ) : (
              <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
                {sessions.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => handleOpenSession(s.id)}
                    className="block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition hover:border-[#0284C7]/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{s.title}</span>
                      <span className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[#0284C7] tabular-nums">
                        {s.accuracyPercent}%
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                      {s.answeredCount}/{s.totalQuestions} answered · {s.createdAt.slice(0, 10)}
                    </div>
                    {s.weakConcepts.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {s.weakConcepts.map((wc) => (
                          <span
                            key={wc}
                            className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-300"
                          >
                            Weak: {wc}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">{activeSession.title}</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Answered: {activeSession.answeredCount}/{activeSession.totalQuestions} · Accuracy:{' '}
                <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                  {activeSession.accuracyPercent}%
                </span>
              </p>
            </div>
            {activeSession.weakConcepts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                <span className="text-amber-300">Weak concepts:</span>
                {activeSession.weakConcepts.map((wc) => (
                  <span key={wc} className="rounded bg-rose-500/15 px-2 py-0.5 text-[11px] text-rose-300">
                    {wc}
                  </span>
                ))}
              </div>
            )}
          </Card>

          {activeSession.questions?.map((q, index) => {
            const answered = q.answeredAt !== null;
            return (
              <Card key={q.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-semibold text-[#0369A1] uppercase">
                      Q{index + 1} · {q.questionType === 'mcq' ? 'Multiple Choice' : 'Short Answer'} ·{' '}
                      {q.conceptTag}
                    </span>
                    <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">{q.prompt}</p>
                  </div>
                  {answered && (
                    <span
                      className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${
                        q.isCorrect
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {q.isCorrect ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {q.isCorrect ? 'Correct' : 'Needs Review'}
                    </span>
                  )}
                </div>

                {!answered ? (
                  <div className="space-y-3">
                    {q.questionType === 'mcq' ? (
                      <div className="space-y-1.5">
                        {q.options.map((opt) => (
                          <label
                            key={opt}
                            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
                              draftAnswers[q.id] === opt
                                ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0C4A6E] dark:bg-[#0284C7]/25 dark:text-[#F0F7FF]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`q-${q.id}`}
                              checked={draftAnswers[q.id] === opt}
                              onChange={() =>
                                setDraftAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className="accent-[#0284C7]"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <textarea
                        rows={3}
                        value={draftAnswers[q.id] ?? ''}
                        onChange={(e) =>
                          setDraftAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Write your recall answer before revealing the solution..."
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[#0284C7] focus:outline-none"
                      />
                    )}

                    <button
                      disabled={submittingQId === q.id}
                      onClick={() => handleSubmitAnswer(q.id)}
                      className="rounded-lg bg-[#0284C7] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#6085D8] disabled:opacity-40"
                    >
                      {submittingQId === q.id ? 'Evaluating...' : 'Submit & Reveal Solution'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs">
                    <div>
                      <span className="text-[var(--text-muted)]">Your Answer: </span>
                      <span className="text-[var(--text-primary)]">{q.userAnswer}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)]">Solution: </span>
                      <span className="font-medium text-emerald-300">{q.correctAnswer}</span>
                    </div>
                    <div className="border-t border-[var(--border-subtle)] pt-2 text-[var(--text-secondary)]">
                      {q.aiFeedback ?? q.explanation}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
