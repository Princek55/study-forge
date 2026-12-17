export type TopicPriority = 'low' | 'medium' | 'high' | 'critical';
export type TopicStatus = 'pending' | 'in_progress' | 'completed';
export type TimerMode = 'topic' | 'pomodoro';
export type TimerStatus = 'idle' | 'running' | 'paused' | 'expired';
export type PomodoroPhase = 'focus' | 'short_break' | 'long_break';
export type RevisionStatus = 'pending' | 'completed';
export type RevisionSource = 'spaced_repetition' | 'quiz_recommendation' | 'exam_prep';
export type StudySessionType = 'topic_timer' | 'pomodoro' | 'focus_45hz' | 'revision';
export type AiProviderType = 'gemini' | 'openai' | 'anthropic' | 'custom';
export type ExplanationLanguage = 'english' | 'hinglish';
export type NoteType = 'short_notes' | 'chapter_summary' | 'ai_explanation';
export type QuestionType = 'mcq' | 'short_answer';
export type PlanStatus = 'planned' | 'completed' | 'missed' | 'rescheduled';

export type NavSection =
  | 'dashboard'
  | 'subjects'
  | 'today'
  | 'weekly'
  | 'revisions'
  | 'focus'
  | 'ai'
  | 'recall'
  | 'analytics'
  | 'exams'
  | 'settings';

export interface Subject {
  id: number;
  name: string;
  color: string;
  icon: string;
  description: string;
  targetWeeklyMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectWithStats extends Subject {
  totalTopics: number;
  completedTopics: number;
  pendingTopics: number;
  overdueTopics: number;
  estimatedMinutes: number;
  actualMinutes: number;
  overdueRevisions: number;
  progressPercent: number;
}

export interface Topic {
  id: number;
  subjectId: number;
  subjectName?: string;
  subjectColor?: string;
  title: string;
  description: string;
  priority: TopicPriority;
  status: TopicStatus;
  estimatedMinutes: number;
  actualMinutes: number;
  deadlineDate: string | null;
  plannedDate: string | null;
  completedAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  isOverdue?: boolean;
}

export interface StudyPlanItem {
  id: number;
  topicId: number;
  topicTitle: string;
  subjectId: number;
  subjectName: string;
  subjectColor: string;
  priority: TopicPriority;
  topicStatus: TopicStatus;
  estimatedMinutes: number;
  actualMinutes: number;
  deadlineDate: string | null;
  scheduledDate: string;
  plannedMinutes: number;
  status: PlanStatus;
  notes: string;
  createdAt: string;
}

export interface StudySession {
  id: number;
  topicId: number | null;
  topicTitle?: string | null;
  subjectId: number | null;
  subjectName?: string | null;
  sessionType: StudySessionType;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  completedTopic: boolean;
  studyDate: string;
}

export interface ActiveTimerState {
  id: number;
  topicId: number | null;
  topicTitle: string;
  subjectId: number | null;
  subjectName: string;
  mode: TimerMode;
  status: TimerStatus;
  plannedSeconds: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  extensionSecondsTotal: number;
  extensionCount: number;
  pomodoroPhase: PomodoroPhase;
  pomodoroCycle: number;
  lastUpdatedAt: string;
}

export interface RevisionItem {
  id: number;
  topicId: number;
  subjectId: number;
  topicTitle: string;
  subjectName: string;
  subjectColor: string;
  revisionNumber: number;
  scheduledDate: string;
  originalScheduledDate: string;
  status: RevisionStatus;
  completedAt: string | null;
  rescheduledCount: number;
  confidenceRating: number | null;
  source: RevisionSource;
  daysOverdue: number;
  bucket: 'overdue' | 'due_today' | 'upcoming' | 'completed';
}

export interface ExamItem {
  id: number;
  subjectId: number;
  subjectName: string;
  subjectColor: string;
  examName: string;
  examDate: string;
  notes: string;
  createdAt: string;
  daysRemaining: number;
  totalTopicsCount: number;
  completedTopicsCount: number;
  incompleteTopicsCount: number;
  overdueRevisionsCount: number;
  readinessPercent: number;
  needsAttention: boolean;
}

export interface ExamPrioritizedTopic {
  topic: Topic;
  examId: number;
  examName: string;
  examDate: string;
  daysRemaining: number;
  urgencyScore: number;
  reason: string;
}

export interface ExamPrepSlot {
  date: string;
  topicId: number;
  topicTitle: string;
  subjectName: string;
  actionType: 'study' | 'revision';
  estimatedMinutes: number;
}

export interface RecoverySuggestion {
  topicId: number;
  topicTitle: string;
  subjectId: number;
  subjectName: string;
  subjectColor: string;
  priority: TopicPriority;
  originalDate: string | null;
  suggestedDate: string;
  plannedMinutes: number;
  reason: string;
}

export interface TopicNote {
  id: number;
  topicId: number | null;
  topicTitle?: string | null;
  subjectId: number | null;
  subjectName?: string | null;
  noteType: NoteType;
  language: ExplanationLanguage;
  title: string;
  content: string;
  createdAt: string;
}

export interface AiConversation {
  id: number;
  title: string;
  language: ExplanationLanguage;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessage {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  language: ExplanationLanguage;
  createdAt: string;
}

export interface QuizQuestion {
  id: number;
  quizSessionId: number;
  topicId: number | null;
  questionType: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  conceptTag: string;
  userAnswer: string | null;
  isCorrect: boolean | null;
  scorePercent: number | null;
  aiFeedback: string | null;
  answeredAt: string | null;
}

export interface QuizSession {
  id: number;
  subjectId: number | null;
  subjectName: string | null;
  title: string;
  topicIds: number[];
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  accuracyPercent: number;
  weakConcepts: string[];
  recommendedTopicIds: number[];
  createdAt: string;
  completedAt: string | null;
  questions?: QuizQuestion[];
}

export interface HeatmapDay {
  date: string;
  studyMinutes: number;
  sessionsCount: number;
  topicsCompleted: number;
  revisionsCompleted: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface DayInspectorDetail {
  date: string;
  studyMinutes: number;
  sessions: StudySession[];
  completedTopics: Topic[];
  completedRevisions: RevisionItem[];
}

export interface WeeklyReportMetrics {
  weekStartDate: string;
  weekEndDate: string;
  totalStudyMinutes: number;
  plannedTopicsCount: number;
  completedTopicsCount: number;
  missedTopicsCount: number;
  revisionTotalDue: number;
  revisionCompletedCount: number;
  revisionCompletionRate: number;
  quizAttemptedCount: number;
  quizAccuracyPercent: number;
  weakSubjects: Array<{ subjectName: string; reason: string }>;
  subjectBreakdown: Array<{
    subjectId: number;
    subjectName: string;
    color: string;
    studyMinutes: number;
    completedTopics: number;
    totalTopics: number;
  }>;
  missedGoals: string[];
}

export interface WeeklyReport {
  id: number;
  weekStartDate: string;
  weekEndDate: string;
  metrics: WeeklyReportMetrics;
  aiSummaryMarkdown: string;
  nextWeekTargets: string[];
  createdAt: string;
}

export interface AppSettings {
  dailyGoalMinutes: number;
  dailyGoalTopics: number;
  pomodoroFocusMinutes: number;
  pomodoroShortBreakMinutes: number;
  pomodoroLongBreakMinutes: number;
  desktopNotifications: boolean;
  revisionReminderEnabled: boolean;
  aiProvider: AiProviderType;
  aiModel: string;
  aiBaseUrl: string;
  shareStudyContextWithAi: boolean;
  defaultLanguage: ExplanationLanguage;
}

export interface ApiKeyStatus {
  provider: AiProviderType;
  configured: boolean;
  maskedKey: string | null;
  encryptionAvailable: boolean;
}

export interface DashboardSummary {
  todayDate: string;
  todayTopics: Topic[];
  todayPlans: StudyPlanItem[];
  completedTopicsCount: number;
  pendingTopicsCount: number;
  overdueTopicsCount: number;
  totalStudyMinutesToday: number;
  totalStudyMinutesWeek: number;
  totalStudyMinutesAllTime: number;
  dailyGoalMinutes: number;
  dailyGoalTopics: number;
  upcomingRevisions: RevisionItem[];
  overdueRevisionsCount: number;
  dueTodayRevisionsCount: number;
  weeklyProgress: Array<{
    date: string;
    label: string;
    studyMinutes: number;
    completedTopics: number;
    goalMinutes: number;
  }>;
  subjectProgress: SubjectWithStats[];
  currentStreak: number;
  longestStreak: number;
  upcomingExams: ExamItem[];
}

export interface GlobalSearchResult {
  type: 'subject' | 'topic' | 'exam' | 'revision' | 'note';
  id: number;
  title: string;
  subtitle: string;
  section: NavSection;
  subjectId?: number;
}

export type SyncTableName =
  | 'subjects'
  | 'topics'
  | 'study_plans'
  | 'study_sessions'
  | 'revisions'
  | 'exams'
  | 'topic_notes'
  | 'ai_conversations'
  | 'ai_messages'
  | 'quiz_sessions'
  | 'quiz_questions'
  | 'weekly_reports'
  | 'app_settings';

export interface SyncOutboxPayload {
  tableName: SyncTableName;
  syncId: string;
  operation: 'upsert' | 'delete';
  queuedAt: string;
  updatedAt: string;
  deletedAt: string | null;
  data: Record<string, unknown> | null;
}

export interface SyncApplyResult {
  applied: number;
  skipped: number;
}

export interface LegacyMigrationSummary {
  hasLegacyData: boolean;
  alreadyMigrated: boolean;
  subjectsCount: number;
  topicsCount: number;
  sessionsCount: number;
  revisionsCount: number;
  examsCount: number;
  notesCount: number;
}

export interface AuthUserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  planTier: 'free' | 'pro' | 'team';
  timezone: string;
  emailConfirmed: boolean;
  createdAt: string;
}

export interface SyncStatusState {
  status: 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
  lastSyncedAt: string | null;
  pendingCount: number;
  errorMessage: string | null;
}
