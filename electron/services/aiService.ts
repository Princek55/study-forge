import { DatabaseSync } from 'node:sqlite';
import {
  AiConversation,
  AiMessage,
  AiProviderType,
  ExplanationLanguage,
  QuestionType,
  QuizQuestion,
  QuizSession,
  WeeklyReport,
} from '../../shared/types';
import { toLocalDateString } from '../../shared/dateUtils';
import { SettingsRepository } from '../db/repositories/settingsRepo';
import { StudyRepository } from '../db/repositories/studyRepo';
import { AnalyticsService } from './analyticsService';
import { SpacedRepetitionService } from './spacedRepetition';
import { SecureKeyVault } from './secureStorage';

export interface AiCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  temperature?: number;
  jsonMode?: boolean;
}

const DEFAULT_MODEL_BY_PROVIDER: Record<AiProviderType, string> = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  custom: 'llama3.1',
};

/**
 * Sanitizes and summarizes study progress for AI context without leaking keys or system paths.
 */
export function buildSanitizedStudyContext(params: {
  today: string;
  subjects: ReturnType<StudyRepository['listSubjectsWithStats']>;
  topics: ReturnType<StudyRepository['listTopics']>;
  revisions: ReturnType<SpacedRepetitionService['listRevisions']>;
  exams: ReturnType<StudyRepository['listExams']>;
  weeklyMetrics: ReturnType<AnalyticsService['computeWeeklyMetrics']>;
}): string {
  const overdueRevs = params.revisions.filter((r) => r.bucket === 'overdue');
  const dueTodayRevs = params.revisions.filter((r) => r.bucket === 'due_today');
  const pendingTopics = params.topics.filter((t) => t.status !== 'completed').slice(0, 25);
  const completedTopics = params.topics.filter((t) => t.status === 'completed').slice(0, 15);
  const upcomingExams = params.exams.filter((e) => e.daysRemaining >= 0).slice(0, 6);

  return JSON.stringify(
    {
      date: params.today,
      weeklyStudyMinutes: params.weeklyMetrics.totalStudyMinutes,
      quizAccuracyPercent: params.weeklyMetrics.quizAccuracyPercent,
      revisionCompletionRate: params.weeklyMetrics.revisionCompletionRate,
      subjects: params.subjects.map((s) => ({
        name: s.name,
        progressPercent: s.progressPercent,
        completedTopics: s.completedTopics,
        totalTopics: s.totalTopics,
        overdueTopics: s.overdueTopics,
        overdueRevisions: s.overdueRevisions,
      })),
      pendingTopics: pendingTopics.map((t) => ({
        subject: t.subjectName,
        title: t.title,
        priority: t.priority,
        estimatedMinutes: t.estimatedMinutes,
        actualMinutes: t.actualMinutes,
        deadlineDate: t.deadlineDate,
        isOverdue: t.isOverdue,
      })),
      recentlyCompletedTopics: completedTopics.map((t) => ({
        subject: t.subjectName,
        title: t.title,
      })),
      overdueRevisionsCount: overdueRevs.length,
      dueTodayRevisionsCount: dueTodayRevs.length,
      overdueRevisionsSample: overdueRevs.slice(0, 8).map((r) => ({
        subject: r.subjectName,
        topic: r.topicTitle,
        daysOverdue: r.daysOverdue,
      })),
      upcomingExams: upcomingExams.map((e) => ({
        examName: e.examName,
        subject: e.subjectName,
        examDate: e.examDate,
        daysRemaining: e.daysRemaining,
        readinessPercent: e.readinessPercent,
      })),
    },
    null,
    2
  );
}

export class AiService {
  constructor(
    private readonly db: DatabaseSync,
    private readonly vault: SecureKeyVault,
    private readonly settingsRepo: SettingsRepository,
    private readonly studyRepo: StudyRepository,
    private readonly srs: SpacedRepetitionService,
    private readonly analytics: AnalyticsService
  ) {}

  private async callProvider(req: AiCompletionRequest): Promise<string> {
    const settings = this.settingsRepo.getAll();
    const provider = settings.aiProvider;
    const apiKey = this.vault.getDecryptedKey(provider);

    if (!apiKey) {
      throw new Error(
        `No API key configured for ${provider}. Open Settings to store your API key securely.`
      );
    }

    const model = settings.aiModel?.trim() || DEFAULT_MODEL_BY_PROVIDER[provider];

    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const contents = [
        ...(req.history ?? []).map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        { role: 'user', parts: [{ text: req.userPrompt }] },
      ];

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.systemPrompt }] },
          contents,
          generationConfig: {
            temperature: req.temperature ?? 0.4,
            ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Gemini API error (${res.status}): ${txt.slice(0, 260)}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!text) throw new Error('Gemini returned an empty response.');
      return text;
    }

    if (provider === 'anthropic') {
      const messages = [
        ...(req.history ?? []).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user' as const, content: req.userPrompt },
      ];
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          temperature: req.temperature ?? 0.4,
          system: req.systemPrompt,
          messages,
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Anthropic API error (${res.status}): ${txt.slice(0, 260)}`);
      }
      const data = (await res.json()) as {
        content?: Array<{ type: string; text?: string }>;
      };
      const text = data.content?.map((c) => c.text ?? '').join('') ?? '';
      if (!text) throw new Error('Anthropic returned an empty response.');
      return text;
    }

    // OpenAI or Custom OpenAI-compatible endpoint
    const baseUrl =
      provider === 'custom' && settings.aiBaseUrl.trim()
        ? settings.aiBaseUrl.trim().replace(/\/+$/, '')
        : 'https://api.openai.com/v1';

    const messages = [
      { role: 'system', content: req.systemPrompt },
      ...(req.history ?? []).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: req.userPrompt },
    ];

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: req.temperature ?? 0.4,
        messages,
        ...(req.jsonMode && provider === 'openai' ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`AI API error (${res.status}): ${txt.slice(0, 260)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    if (!text) throw new Error('AI provider returned an empty response.');
    return text;
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    try {
      const reply = await this.callProvider({
        systemPrompt: 'Reply briefly.',
        userPrompt: 'Respond with: STUDYFORGE connection verified.',
        temperature: 0,
      });
      return { ok: true, message: reply.slice(0, 120) };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  }

  private getStudyContextBlock(): string {
    const settings = this.settingsRepo.getAll();
    if (!settings.shareStudyContextWithAi) {
      return 'User disabled sharing study metadata context.';
    }
    const today = toLocalDateString();
    return buildSanitizedStudyContext({
      today,
      subjects: this.studyRepo.listSubjectsWithStats(today),
      topics: this.studyRepo.listTopics(undefined, today),
      revisions: this.srs.listRevisions(today),
      exams: this.studyRepo.listExams(today),
      weeklyMetrics: this.analytics.computeWeeklyMetrics(today),
    });
  }

  // ---------------- CONVERSATIONS & ASSISTANT ----------------

  listConversations(): AiConversation[] {
    const rows = this.db
      .prepare('SELECT * FROM ai_conversations ORDER BY updated_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: Number(r.id),
      title: String(r.title),
      language: String(r.language) as ExplanationLanguage,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  listMessages(conversationId: number): AiMessage[] {
    const rows = this.db
      .prepare('SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY id ASC')
      .all(conversationId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: Number(r.id),
      conversationId: Number(r.conversation_id),
      role: String(r.role) as 'user' | 'assistant',
      content: String(r.content),
      language: String(r.language) as ExplanationLanguage,
      createdAt: String(r.created_at),
    }));
  }

  deleteConversation(conversationId: number): void {
    this.db.prepare('DELETE FROM ai_conversations WHERE id = ?').run(conversationId);
  }

  async sendAssistantMessage(input: {
    conversationId?: number;
    message: string;
    language: ExplanationLanguage;
    taskKind:
      | 'chat'
      | 'explain'
      | 'short_notes'
      | 'summarize'
      | 'daily_plan'
      | 'weak_subjects'
      | 'recommend_next'
      | 'analyze_history';
    topicId?: number;
    subjectId?: number;
  }): Promise<{ conversation: AiConversation; userMessage: AiMessage; assistantMessage: AiMessage }> {
    const now = new Date().toISOString();
    let convId = input.conversationId;

    if (!convId) {
      const title = input.message.slice(0, 56) + (input.message.length > 56 ? '…' : '');
      const res = this.db
        .prepare('INSERT INTO ai_conversations (title, language, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run(title, input.language, now, now);
      convId = Number(res.lastInsertRowid);
    }

    const history = this.listMessages(convId).slice(-12);

    const langDirective =
      input.language === 'hinglish'
        ? 'Explain clearly in natural, easy-to-understand Hinglish (simple English technical terms mixed with conversational Hindi in Latin script).'
        : 'Explain clearly in simple, crisp English suitable for focused exam/concept mastery.';

    const topic = input.topicId ? this.studyRepo.getTopicById(input.topicId) : null;
    const subject = input.subjectId ? this.studyRepo.getSubjectById(input.subjectId) : null;
    const focusLine = topic
      ? `Target Topic: ${topic.title} (Subject: ${topic.subjectName}, Status: ${topic.status}, Est: ${topic.estimatedMinutes}m)`
      : subject
      ? `Target Subject: ${subject.name}`
      : '';

    const systemPrompt = [
      'You are STUDYFORGE AI, a disciplined personal study mentor.',
      langDirective,
      'Be practical, concise, accurate, and actionable. Format output cleanly with Markdown headings and bullet points.',
      focusLine,
      `Task Mode: ${input.taskKind}`,
      'Current Student Study Context (JSON):',
      this.getStudyContextBlock(),
    ]
      .filter(Boolean)
      .join('\n\n');

    const replyText = await this.callProvider({
      systemPrompt,
      userPrompt: input.message,
      history: history.map((m) => ({ role: m.role, content: m.content })),
    });

    const userMsgRes = this.db
      .prepare('INSERT INTO ai_messages (conversation_id, role, content, language, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(convId, 'user', input.message, input.language, now);

    const assistantNow = new Date().toISOString();
    const aiMsgRes = this.db
      .prepare('INSERT INTO ai_messages (conversation_id, role, content, language, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(convId, 'assistant', replyText, input.language, assistantNow);

    this.db.prepare('UPDATE ai_conversations SET updated_at = ?, language = ? WHERE id = ?').run(assistantNow, input.language, convId);

    // Automatically archive short notes / summaries / explanations to topic_notes when linked to a topic
    if (
      (input.taskKind === 'short_notes' || input.taskKind === 'summarize' || input.taskKind === 'explain') &&
      (input.topicId || input.subjectId)
    ) {
      const noteType =
        input.taskKind === 'short_notes'
          ? 'short_notes'
          : input.taskKind === 'summarize'
          ? 'chapter_summary'
          : 'ai_explanation';
      this.studyRepo.saveTopicNote({
        topicId: input.topicId ?? null,
        subjectId: topic?.subjectId ?? input.subjectId ?? null,
        noteType,
        language: input.language,
        title: `${topic?.title ?? subject?.name ?? 'Study'} (${noteType.replace('_', ' ')})`,
        content: replyText,
      });
    }

    const conversation = this.listConversations().find((c) => c.id === convId)!;
    const messages = this.listMessages(convId);
    const userMessage = messages.find((m) => m.id === Number(userMsgRes.lastInsertRowid))!;
    const assistantMessage = messages.find((m) => m.id === Number(aiMsgRes.lastInsertRowid))!;

    return { conversation, userMessage, assistantMessage };
  }

  // ---------------- ACTIVE RECALL QUIZ ENGINE ----------------

  async generateQuizSession(input: {
    topicIds: number[];
    questionCount: number;
    includeMcq: boolean;
    includeShortAnswer: boolean;
    language: ExplanationLanguage;
  }): Promise<QuizSession> {
    const topics = input.topicIds
      .map((id) => this.studyRepo.getTopicById(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    if (topics.length === 0) throw new Error('Select at least one valid topic for Active Recall.');

    const allowedTypes: QuestionType[] = [];
    if (input.includeMcq) allowedTypes.push('mcq');
    if (input.includeShortAnswer) allowedTypes.push('short_answer');
    if (allowedTypes.length === 0) allowedTypes.push('mcq');

    const langRule =
      input.language === 'hinglish'
        ? 'Use simple Hinglish where helpful for clarity, keeping technical terms accurate.'
        : 'Use clear, concise English.';

    const prompt = `Generate exactly ${input.questionCount} active recall quiz questions covering these topics:
${topics.map((t) => `- [topicId:${t.id}] ${t.title} (${t.subjectName}) ${t.description ? ': ' + t.description : ''}`).join('\n')}

Allowed question types: ${allowedTypes.join(', ')}.
${langRule}

Return ONLY valid JSON with shape:
{
  "title": "short quiz title",
  "questions": [
    {
      "topicId": 1,
      "questionType": "mcq" | "short_answer",
      "prompt": "question text",
      "options": ["A", "B", "C", "D"],
      "correctAnswer": "exact matching option text for mcq, or ideal concise answer for short_answer",
      "explanation": "why this answer is right and common pitfalls",
      "conceptTag": "2-4 word subconcept tag"
    }
  ]
}
For short_answer questions, set "options": [].`;

    const raw = await this.callProvider({
      systemPrompt: 'You are an expert Active Recall exam writer. Output strictly valid JSON.',
      userPrompt: prompt,
      jsonMode: true,
      temperature: 0.35,
    });

    const parsed = parseJsonFromAi<{
      title?: string;
      questions?: Array<{
        topicId?: number;
        questionType?: QuestionType;
        prompt: string;
        options?: string[];
        correctAnswer: string;
        explanation: string;
        conceptTag?: string;
      }>;
    }>(raw);

    if (!parsed.questions || parsed.questions.length === 0) {
      throw new Error('AI did not return valid quiz questions. Try again.');
    }

    const now = new Date().toISOString();
    const subjectId = topics[0]?.subjectId ?? null;
    const title = parsed.title?.trim() || `Active Recall: ${topics.map((t) => t.title).slice(0, 2).join(', ')}`;

    const sessRes = this.db
      .prepare(
        `INSERT INTO quiz_sessions (
           subject_id, title, topic_ids_json, total_questions, answered_count,
           correct_count, accuracy_percent, weak_concepts_json, recommended_topic_ids_json, created_at
         ) VALUES (?, ?, ?, ?, 0, 0, 0, '[]', '[]', ?)`
      )
      .run(subjectId, title, JSON.stringify(topics.map((t) => t.id)), parsed.questions.length, now);

    const sessionId = Number(sessRes.lastInsertRowid);
    const insertQ = this.db.prepare(
      `INSERT INTO quiz_questions (
         quiz_session_id, topic_id, question_type, prompt, options_json,
         correct_answer, explanation, concept_tag
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const q of parsed.questions) {
      const validTopicId =
        q.topicId && topics.some((t) => t.id === q.topicId) ? q.topicId : topics[0].id;
      const qType: QuestionType = q.questionType === 'short_answer' ? 'short_answer' : 'mcq';
      const options = qType === 'mcq' ? (q.options ?? []).slice(0, 6) : [];
      insertQ.run(
        sessionId,
        validTopicId,
        qType,
        q.prompt,
        JSON.stringify(options),
        q.correctAnswer,
        q.explanation,
        q.conceptTag ?? 'Core Concept'
      );
    }

    return this.getQuizSession(sessionId)!;
  }

  async submitQuizAnswer(input: { questionId: number; userAnswer: string }): Promise<{
    question: QuizQuestion;
    session: QuizSession;
    recommendedRevisionCreated: boolean;
  }> {
    const qRow = this.db
      .prepare('SELECT * FROM quiz_questions WHERE id = ?')
      .get(input.questionId) as Record<string, unknown> | undefined;
    if (!qRow) throw new Error('Quiz question not found');

    const question = this.mapQuizQuestion(qRow);
    let isCorrect = false;
    let scorePercent = 0;
    let aiFeedback = question.explanation;

    if (question.questionType === 'mcq') {
      const normUser = input.userAnswer.trim().toLowerCase();
      const normCorrect = question.correctAnswer.trim().toLowerCase();
      isCorrect = normUser === normCorrect;
      scorePercent = isCorrect ? 100 : 0;
      aiFeedback = isCorrect
        ? `Correct! ${question.explanation}`
        : `Not quite. Correct answer: "${question.correctAnswer}". ${question.explanation}`;
    } else {
      // Evaluate short-answer using AI if key is available, otherwise keyword/semantic fallback
      try {
        const evalRaw = await this.callProvider({
          systemPrompt: 'Grade a student short-answer response fairly and return strictly JSON.',
          userPrompt: `Question: ${question.prompt}
Expected Key Answer: ${question.correctAnswer}
Student Answer: ${input.userAnswer}
Return JSON: { "isCorrect": boolean, "scorePercent": number (0-100), "feedback": "concise explanation of what was right/missed" }`,
          jsonMode: true,
          temperature: 0.1,
        });
        const evalParsed = parseJsonFromAi<{
          isCorrect: boolean;
          scorePercent: number;
          feedback: string;
        }>(evalRaw);
        isCorrect = Boolean(evalParsed.isCorrect || evalParsed.scorePercent >= 65);
        scorePercent = Math.max(0, Math.min(100, Math.round(Number(evalParsed.scorePercent ?? (isCorrect ? 100 : 0)))));
        aiFeedback = evalParsed.feedback || question.explanation;
      } catch {
        const expectedTokens = question.correctAnswer
          .toLowerCase()
          .split(/\W+/)
          .filter((w) => w.length > 3);
        const answerLower = input.userAnswer.toLowerCase();
        const hits = expectedTokens.filter((tok) => answerLower.includes(tok)).length;
        const ratio = expectedTokens.length > 0 ? hits / expectedTokens.length : 0;
        scorePercent = Math.round(ratio * 100);
        isCorrect = scorePercent >= 60;
        aiFeedback = `${isCorrect ? 'Good answer.' : 'Needs review.'} Reference answer: ${question.correctAnswer}. ${question.explanation}`;
      }
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE quiz_questions
         SET user_answer = ?, is_correct = ?, score_percent = ?, ai_feedback = ?, answered_at = ?
         WHERE id = ?`
      )
      .run(input.userAnswer, isCorrect ? 1 : 0, scorePercent, aiFeedback, now, question.id);

    // Recompute session stats & weak concepts
    const allQs = this.db
      .prepare('SELECT * FROM quiz_questions WHERE quiz_session_id = ?')
      .all(question.quizSessionId) as Array<Record<string, unknown>>;

    const answered = allQs.filter((r) => r.answered_at !== null);
    const correct = answered.filter((r) => Number(r.is_correct) === 1);
    const accuracy = answered.length > 0 ? Math.round((correct.length / answered.length) * 100) : 0;
    const weakConcepts = Array.from(
      new Set(answered.filter((r) => Number(r.is_correct) === 0).map((r) => String(r.concept_tag)))
    );
    const recommendedTopicIds = Array.from(
      new Set(
        answered
          .filter((r) => Number(r.is_correct) === 0 && r.topic_id !== null)
          .map((r) => Number(r.topic_id))
      )
    );

    const completedAt = answered.length === allQs.length ? now : null;
    this.db
      .prepare(
        `UPDATE quiz_sessions
         SET answered_count = ?, correct_count = ?, accuracy_percent = ?,
             weak_concepts_json = ?, recommended_topic_ids_json = ?, completed_at = ?
         WHERE id = ?`
      )
      .run(
        answered.length,
        correct.length,
        accuracy,
        JSON.stringify(weakConcepts),
        JSON.stringify(recommendedTopicIds),
        completedAt,
        question.quizSessionId
      );

    // Recommend targeted revision if answered wrong
    let recommendedRevisionCreated = false;
    if (!isCorrect && question.topicId !== null) {
      this.srs.scheduleTargetedRevision(question.topicId, toLocalDateString(), 'quiz_recommendation');
      recommendedRevisionCreated = true;
    }

    const session = this.getQuizSession(question.quizSessionId)!;
    const updatedQ = session.questions!.find((q) => q.id === question.id)!;

    return { question: updatedQ, session, recommendedRevisionCreated };
  }

  listQuizSessions(): QuizSession[] {
    const rows = this.db
      .prepare(
        `SELECT qs.*, s.name AS subject_name
         FROM quiz_sessions qs
         LEFT JOIN subjects s ON s.id = qs.subject_id
         ORDER BY qs.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapQuizSession(r, false));
  }

  getQuizSession(id: number): QuizSession | null {
    const row = this.db
      .prepare(
        `SELECT qs.*, s.name AS subject_name
         FROM quiz_sessions qs
         LEFT JOIN subjects s ON s.id = qs.subject_id
         WHERE qs.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapQuizSession(row, true) : null;
  }

  // ---------------- WEEKLY AI PERFORMANCE REPORT ----------------

  async generateWeeklyReport(referenceDate: string = toLocalDateString()): Promise<WeeklyReport> {
    const metrics = this.analytics.computeWeeklyMetrics(referenceDate);
    let aiSummaryMarkdown = '';
    let nextWeekTargets: string[] = [];

    try {
      const raw = await this.callProvider({
        systemPrompt:
          'You are STUDYFORGE performance analyst. Produce realistic, encouraging, data-driven weekly study reports. Return JSON.',
        userPrompt: `Weekly metrics JSON:
${JSON.stringify(metrics, null, 2)}

Return JSON:
{
  "summaryMarkdown": "Concise markdown report covering total hours, planned vs completed, subject progress, revision rate, quiz performance, weak areas, and missed goals",
  "nextWeekTargets": ["Target 1", "Target 2", "Target 3", "Target 4"]
}`,
        jsonMode: true,
        temperature: 0.3,
      });

      const parsed = parseJsonFromAi<{
        summaryMarkdown?: string;
        nextWeekTargets?: string[];
      }>(raw);
      aiSummaryMarkdown = parsed.summaryMarkdown ?? '';
      nextWeekTargets = Array.isArray(parsed.nextWeekTargets) ? parsed.nextWeekTargets : [];
    } catch {
      // Deterministic offline report fallback when API key is missing or offline
      aiSummaryMarkdown = [
        `### Weekly Performance Summary (${metrics.weekStartDate} to ${metrics.weekEndDate})`,
        `- **Total Study Time:** ${Math.round((metrics.totalStudyMinutes / 60) * 10) / 10} hours (${metrics.totalStudyMinutes} mins)`,
        `- **Topics:** ${metrics.completedTopicsCount} completed / ${metrics.plannedTopicsCount} planned (${metrics.missedTopicsCount} missed)`,
        `- **Revision Completion Rate:** ${metrics.revisionCompletionRate}% (${metrics.revisionCompletedCount}/${metrics.revisionTotalDue} due this week)`,
        `- **Active Recall Accuracy:** ${metrics.quizAccuracyPercent}% across ${metrics.quizAttemptedCount} answered questions`,
        metrics.weakSubjects.length > 0
          ? `- **Focus Areas:** ${metrics.weakSubjects.map((w) => `${w.subjectName} (${w.reason})`).join('; ')}`
          : '- **Focus Areas:** All active subjects are on track.',
        metrics.missedGoals.length > 0
          ? `- **Missed Goals:** ${metrics.missedGoals.join(' | ')}`
          : '- **Missed Goals:** All weekly targets met.',
      ].join('\n');

      nextWeekTargets = [
        'Clear all overdue revisions in Revision Center before starting new topics.',
        metrics.weakSubjects[0]
          ? `Dedicate 2 extra focus sessions to ${metrics.weakSubjects[0].subjectName}.`
          : 'Maintain daily study streak and complete planned topics on schedule.',
        'Run at least 2 Active Recall quizzes on recently completed topics.',
      ];
    }

    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO weekly_reports (
           week_start_date, week_end_date, metrics_json, ai_summary_markdown,
           next_week_targets_json, created_at
         ) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        metrics.weekStartDate,
        metrics.weekEndDate,
        JSON.stringify(metrics),
        aiSummaryMarkdown,
        JSON.stringify(nextWeekTargets),
        now
      );

    return {
      id: Number(res.lastInsertRowid),
      weekStartDate: metrics.weekStartDate,
      weekEndDate: metrics.weekEndDate,
      metrics,
      aiSummaryMarkdown,
      nextWeekTargets,
      createdAt: now,
    };
  }

  listWeeklyReports(): WeeklyReport[] {
    const rows = this.db
      .prepare('SELECT * FROM weekly_reports ORDER BY created_at DESC LIMIT 24')
      .all() as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: Number(r.id),
      weekStartDate: String(r.week_start_date),
      weekEndDate: String(r.week_end_date),
      metrics: JSON.parse(String(r.metrics_json)),
      aiSummaryMarkdown: String(r.ai_summary_markdown),
      nextWeekTargets: JSON.parse(String(r.next_week_targets_json)),
      createdAt: String(r.created_at),
    }));
  }

  private mapQuizQuestion(row: Record<string, unknown>): QuizQuestion {
    return {
      id: Number(row.id),
      quizSessionId: Number(row.quiz_session_id),
      topicId: row.topic_id !== null ? Number(row.topic_id) : null,
      questionType: String(row.question_type) as QuestionType,
      prompt: String(row.prompt),
      options: JSON.parse(String(row.options_json ?? '[]')),
      correctAnswer: String(row.correct_answer),
      explanation: String(row.explanation),
      conceptTag: String(row.concept_tag ?? 'Core Concept'),
      userAnswer: row.user_answer !== null ? String(row.user_answer) : null,
      isCorrect: row.is_correct !== null ? Boolean(row.is_correct) : null,
      scorePercent: row.score_percent !== null ? Number(row.score_percent) : null,
      aiFeedback: row.ai_feedback !== null ? String(row.ai_feedback) : null,
      answeredAt: row.answered_at !== null ? String(row.answered_at) : null,
    };
  }

  private mapQuizSession(row: Record<string, unknown>, includeQuestions: boolean): QuizSession {
    const id = Number(row.id);
    const questions = includeQuestions
      ? (
          this.db
            .prepare('SELECT * FROM quiz_questions WHERE quiz_session_id = ? ORDER BY id ASC')
            .all(id) as Array<Record<string, unknown>>
        ).map((q) => this.mapQuizQuestion(q))
      : undefined;

    return {
      id,
      subjectId: row.subject_id !== null ? Number(row.subject_id) : null,
      subjectName: row.subject_name ? String(row.subject_name) : null,
      title: String(row.title),
      topicIds: JSON.parse(String(row.topic_ids_json ?? '[]')),
      totalQuestions: Number(row.total_questions),
      answeredCount: Number(row.answered_count),
      correctCount: Number(row.correct_count),
      accuracyPercent: Number(row.accuracy_percent),
      weakConcepts: JSON.parse(String(row.weak_concepts_json ?? '[]')),
      recommendedTopicIds: JSON.parse(String(row.recommended_topic_ids_json ?? '[]')),
      createdAt: String(row.created_at),
      completedAt: row.completed_at ? String(row.completed_at) : null,
      questions,
    };
  }
}

export function parseJsonFromAi<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}
