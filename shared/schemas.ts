import { z } from 'zod';

export const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date');

export const subjectInputSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, 'Subject name is required').max(80),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color').default('#7C5CFC'),
  icon: z.string().trim().min(1).max(32).default('BookOpen'),
  description: z.string().trim().max(500).default(''),
  targetWeeklyMinutes: z.number().int().min(30).max(6000).default(300),
});

export const topicInputSchema = z.object({
  id: z.number().int().positive().optional(),
  subjectId: z.number().int().positive(),
  title: z.string().trim().min(1, 'Topic title is required').max(140),
  description: z.string().trim().max(2000).default(''),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  status: z.enum(['pending', 'in_progress', 'completed']).default('pending'),
  estimatedMinutes: z.number().int().min(5).max(1440).default(45),
  deadlineDate: dateStringSchema.nullable().optional(),
  plannedDate: dateStringSchema.nullable().optional(),
});

export const studyPlanInputSchema = z.object({
  topicId: z.number().int().positive(),
  scheduledDate: dateStringSchema,
  plannedMinutes: z.number().int().min(5).max(720).default(45),
  notes: z.string().trim().max(500).default(''),
});

export const timerStartSchema = z.object({
  topicId: z.number().int().positive().nullable(),
  mode: z.enum(['topic', 'pomodoro']),
  durationMinutes: z.number().int().min(1).max(600),
});

export const timerExtendSchema = z.object({
  additionalMinutes: z.number().int().min(1).max(240),
});

export const revisionRescheduleSchema = z.object({
  revisionId: z.number().int().positive(),
  newDate: dateStringSchema,
  shiftSubsequent: z.boolean().default(true),
});

export const revisionCompleteSchema = z.object({
  revisionId: z.number().int().positive(),
  confidenceRating: z.number().int().min(1).max(5).optional(),
});

export const examInputSchema = z.object({
  id: z.number().int().positive().optional(),
  subjectId: z.number().int().positive(),
  examName: z.string().trim().min(1, 'Exam name is required').max(120),
  examDate: dateStringSchema,
  notes: z.string().trim().max(1000).default(''),
});

export const settingsUpdateSchema = z.object({
  dailyGoalMinutes: z.number().int().min(15).max(960).optional(),
  dailyGoalTopics: z.number().int().min(1).max(30).optional(),
  pomodoroFocusMinutes: z.number().int().min(5).max(120).optional(),
  pomodoroShortBreakMinutes: z.number().int().min(1).max(45).optional(),
  pomodoroLongBreakMinutes: z.number().int().min(5).max(60).optional(),
  desktopNotifications: z.boolean().optional(),
  revisionReminderEnabled: z.boolean().optional(),
  aiProvider: z.enum(['gemini', 'openai', 'anthropic', 'custom']).optional(),
  aiModel: z.string().trim().min(1).max(120).optional(),
  aiBaseUrl: z.string().trim().max(300).optional(),
  shareStudyContextWithAi: z.boolean().optional(),
  defaultLanguage: z.enum(['english', 'hinglish']).optional(),
});

export const aiKeySaveSchema = z.object({
  provider: z.enum(['gemini', 'openai', 'anthropic', 'custom']),
  apiKey: z.string().trim().min(4, 'API key is too short').max(500),
});

export const aiChatInputSchema = z.object({
  conversationId: z.number().int().positive().optional(),
  message: z.string().trim().min(1).max(4000),
  language: z.enum(['english', 'hinglish']).default('english'),
  taskKind: z
    .enum([
      'chat',
      'explain',
      'short_notes',
      'summarize',
      'daily_plan',
      'weak_subjects',
      'recommend_next',
      'analyze_history',
    ])
    .default('chat'),
  topicId: z.number().int().positive().optional(),
  subjectId: z.number().int().positive().optional(),
});

export const quizGenerateSchema = z.object({
  topicIds: z.array(z.number().int().positive()).min(1).max(10),
  questionCount: z.number().int().min(2).max(15).default(5),
  includeMcq: z.boolean().default(true),
  includeShortAnswer: z.boolean().default(true),
  language: z.enum(['english', 'hinglish']).default('english'),
});

export const quizAnswerSchema = z.object({
  questionId: z.number().int().positive(),
  userAnswer: z.string().trim().min(1, 'Please enter or select an answer').max(2000),
});
