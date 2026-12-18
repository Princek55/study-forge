import type {
  ActiveTimerState,
  AiConversation,
  AiMessage,
  AiProviderType,
  ApiKeyStatus,
  AppSettings,
  DashboardSummary,
  DayInspectorDetail,
  ExamItem,
  ExamPrepSlot,
  ExamPrioritizedTopic,
  ExplanationLanguage,
  GlobalSearchResult,
  HeatmapDay,
  LegacyMigrationSummary,
  QuizSession,
  QuizQuestion,
  RecoverySuggestion,
  RevisionItem,
  StudyPlanItem,
  Subject,
  SubjectWithStats,
  SyncApplyResult,
  SyncOutboxPayload,
  SyncTableName,
  Topic,
  TopicNote,
  WeeklyReport,
} from './types';

export interface StudyForgeApi {
  // Dashboard & Analytics
  getDashboardSummary: () => Promise<DashboardSummary>;
  getConsistencyHeatmap: (daysCount?: number) => Promise<HeatmapDay[]>;
  getDayInspector: (date: string) => Promise<DayInspectorDetail>;
  globalSearch: (query: string) => Promise<GlobalSearchResult[]>;

  // Subjects & Topics
  listSubjects: () => Promise<SubjectWithStats[]>;
  upsertSubject: (input: {
    id?: number;
    name: string;
    color: string;
    icon: string;
    description: string;
    targetWeeklyMinutes: number;
  }) => Promise<Subject>;
  deleteSubject: (id: number) => Promise<void>;

  listTopics: (filters?: { subjectId?: number; status?: Topic['status'] }) => Promise<Topic[]>;
  upsertTopic: (input: {
    id?: number;
    subjectId: number;
    title: string;
    description: string;
    priority: Topic['priority'];
    status: Topic['status'];
    estimatedMinutes: number;
    deadlineDate?: string | null;
    plannedDate?: string | null;
  }) => Promise<Topic>;
  completeTopic: (topicId: number) => Promise<RevisionItem[]>;
  reorderTopics: (subjectId: number, orderedTopicIds: number[]) => Promise<void>;
  deleteTopic: (id: number) => Promise<void>;

  // Study Plans & Recovery
  listStudyPlans: (startDate: string, endDate: string) => Promise<StudyPlanItem[]>;
  upsertStudyPlan: (input: {
    topicId: number;
    scheduledDate: string;
    plannedMinutes: number;
    notes: string;
  }) => Promise<StudyPlanItem>;
  deleteStudyPlan: (planId: number) => Promise<void>;
  generateRecoveryPlan: () => Promise<RecoverySuggestion[]>;
  applyRecoveryPlan: (items: Array<{ topicId: number; scheduledDate: string; plannedMinutes: number }>) => Promise<void>;

  // Smart Timer & Pomodoro
  getTimerState: () => Promise<ActiveTimerState>;
  startTimer: (input: { topicId: number | null; mode: 'topic' | 'pomodoro'; durationMinutes: number }) => Promise<ActiveTimerState>;
  pauseTimer: () => Promise<ActiveTimerState>;
  resumeTimer: () => Promise<ActiveTimerState>;
  extendTimer: (additionalMinutes: number) => Promise<ActiveTimerState>;
  advancePomodoroPhase: () => Promise<ActiveTimerState>;
  completeTimerTopic: () => Promise<{ timer: ActiveTimerState; revisionsScheduled: number }>;
  stopTimer: () => Promise<ActiveTimerState>;
  logFocusAudioSession: (durationSeconds: number, topicId: number | null) => Promise<void>;
  onTimerUpdate: (cb: (state: ActiveTimerState) => void) => () => void;
  onTimerExpired: (cb: (state: ActiveTimerState) => void) => () => void;

  // Spaced Repetition
  listRevisions: () => Promise<RevisionItem[]>;
  completeRevision: (revisionId: number, confidenceRating?: number) => Promise<RevisionItem>;
  rescheduleRevision: (revisionId: number, newDate: string, shiftSubsequent?: boolean) => Promise<RevisionItem>;

  // Exams
  listExams: () => Promise<ExamItem[]>;
  upsertExam: (input: {
    id?: number;
    subjectId: number;
    examName: string;
    examDate: string;
    notes: string;
  }) => Promise<ExamItem>;
  deleteExam: (id: number) => Promise<void>;
  getExamPrioritizedTopics: () => Promise<ExamPrioritizedTopic[]>;
  generateExamPrepPlan: (examId: number) => Promise<ExamPrepSlot[]>;

  // AI Assistant & Notes
  listAiConversations: () => Promise<AiConversation[]>;
  listAiMessages: (conversationId: number) => Promise<AiMessage[]>;
  deleteAiConversation: (conversationId: number) => Promise<void>;
  sendAiMessage: (input: {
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
  }) => Promise<{ conversation: AiConversation; userMessage: AiMessage; assistantMessage: AiMessage }>;
  listTopicNotes: (subjectId?: number) => Promise<TopicNote[]>;
  deleteTopicNote: (id: number) => Promise<void>;
  testAiConnection: () => Promise<{ ok: boolean; message: string }>;

  // Active Recall
  generateQuizSession: (input: {
    topicIds: number[];
    questionCount: number;
    includeMcq: boolean;
    includeShortAnswer: boolean;
    language: ExplanationLanguage;
  }) => Promise<QuizSession>;
  submitQuizAnswer: (input: { questionId: number; userAnswer: string }) => Promise<{
    question: QuizQuestion;
    session: QuizSession;
    recommendedRevisionCreated: boolean;
  }>;
  listQuizSessions: () => Promise<QuizSession[]>;
  getQuizSession: (id: number) => Promise<QuizSession | null>;

  // Weekly Reports
  generateWeeklyReport: (referenceDate?: string) => Promise<WeeklyReport>;
  listWeeklyReports: () => Promise<WeeklyReport[]>;

  // Settings, Security & CSV Export
  getSettings: () => Promise<AppSettings>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  getApiKeyStatuses: () => Promise<ApiKeyStatus[]>;
  saveApiKey: (provider: AiProviderType, apiKey: string) => Promise<ApiKeyStatus>;
  deleteApiKey: (provider: AiProviderType) => Promise<ApiKeyStatus>;
  exportCsv: (kind: 'topics' | 'revisions' | 'sessions') => Promise<{ saved: boolean; filePath?: string }>;

  // Multi-user Workspace & Cloud Sync Local Bridge
  switchUserWorkspace: (userId: string | null) => Promise<void>;
  inspectLegacyData: () => Promise<LegacyMigrationSummary>;
  migrateLegacyDataToCurrentUser: () => Promise<LegacyMigrationSummary>;
  dismissLegacyMigrationPrompt: () => Promise<void>;
  syncGetOutbox: () => Promise<SyncOutboxPayload[]>;
  syncAckOutbox: (items: Array<{ tableName: SyncTableName; syncId: string; queuedAt: string }>) => Promise<void>;
  syncApplyRemoteBatch: (records: SyncOutboxPayload[]) => Promise<SyncApplyResult>;
  syncGetCursor: () => Promise<string | null>;
  syncSetCursor: (cursor: string) => Promise<void>;
  syncQueueAllLocalForUpload: () => Promise<number>;
  openExternalUrl: (url: string) => Promise<void>;
  onAuthDeepLink: (cb: (url: string) => void) => () => void;
}
