import fs from 'node:fs';
import { BrowserWindow, dialog, ipcMain } from 'electron';
import { z } from 'zod';
import {
  aiChatInputSchema,
  aiKeySaveSchema,
  dateStringSchema,
  examInputSchema,
  quizAnswerSchema,
  quizGenerateSchema,
  revisionCompleteSchema,
  revisionRescheduleSchema,
  settingsUpdateSchema,
  studyPlanInputSchema,
  subjectInputSchema,
  timerExtendSchema,
  timerStartSchema,
  topicInputSchema,
} from '../../shared/schemas';
import { AiProviderType } from '../../shared/types';
import { toLocalDateString } from '../../shared/dateUtils';
import { SettingsRepository } from '../db/repositories/settingsRepo';
import { StudyRepository } from '../db/repositories/studyRepo';
import { AiService } from '../services/aiService';
import { AnalyticsService } from '../services/analyticsService';
import { CsvExportService } from '../services/csvExportService';
import { RecoveryAndExamPlanner } from '../services/recoveryPlanner';
import { SecureKeyVault } from '../services/secureStorage';
import { SpacedRepetitionService } from '../services/spacedRepetition';
import { TimerService } from '../services/timerService';

export interface HandlerServices {
  studyRepo: StudyRepository;
  settingsRepo: SettingsRepository;
  srs: SpacedRepetitionService;
  timerService: TimerService;
  recoveryPlanner: RecoveryAndExamPlanner;
  analytics: AnalyticsService;
  csvExport: CsvExportService;
  vault: SecureKeyVault;
  aiService: AiService;
  getWindow: () => BrowserWindow | null;
}

export function registerIpcHandlers(services: HandlerServices): void {
  const {
    studyRepo,
    settingsRepo,
    srs,
    timerService,
    recoveryPlanner,
    analytics,
    csvExport,
    vault,
    aiService,
    getWindow,
  } = services;

  // Dashboard & Search
  ipcMain.handle('dashboard:summary', () => analytics.getDashboardSummary());
  ipcMain.handle('analytics:heatmap', (_, daysCount?: number) =>
    analytics.getConsistencyHeatmap(typeof daysCount === 'number' && daysCount > 0 ? daysCount : 364)
  );
  ipcMain.handle('analytics:dayInspector', (_, date: string) => {
    const validDate = dateStringSchema.parse(date);
    return analytics.getDayInspectorDetail(validDate);
  });
  ipcMain.handle('search:global', (_, query: string) =>
    studyRepo.globalSearch(z.string().max(120).parse(query))
  );

  // Subjects & Topics
  ipcMain.handle('subjects:list', () => studyRepo.listSubjectsWithStats());
  ipcMain.handle('subjects:upsert', (_, raw) =>
    studyRepo.upsertSubject(subjectInputSchema.parse(raw))
  );
  ipcMain.handle('subjects:delete', (_, id: number) =>
    studyRepo.deleteSubject(z.number().int().positive().parse(id))
  );

  ipcMain.handle('topics:list', (_, filters?: { subjectId?: number; status?: 'pending' | 'in_progress' | 'completed' }) =>
    studyRepo.listTopics(filters)
  );
  ipcMain.handle('topics:upsert', (_, raw) => {
    const parsed = topicInputSchema.parse(raw);
    const saved = studyRepo.upsertTopic(parsed);
    if (saved.status === 'completed') {
      srs.completeTopicAndScheduleRevisions(saved.id, toLocalDateString());
    }
    return saved;
  });
  ipcMain.handle('topics:complete', (_, topicId: number) =>
    srs.completeTopicAndScheduleRevisions(z.number().int().positive().parse(topicId))
  );
  ipcMain.handle('topics:reorder', (_, subjectId: number, orderedIds: number[]) =>
    studyRepo.reorderTopics(
      z.number().int().positive().parse(subjectId),
      z.array(z.number().int().positive()).parse(orderedIds)
    )
  );
  ipcMain.handle('topics:delete', (_, id: number) =>
    studyRepo.deleteTopic(z.number().int().positive().parse(id))
  );

  // Study Plans & Recovery
  ipcMain.handle('plans:list', (_, startDate: string, endDate: string) =>
    studyRepo.listStudyPlansForRange(dateStringSchema.parse(startDate), dateStringSchema.parse(endDate))
  );
  ipcMain.handle('plans:upsert', (_, raw) =>
    studyRepo.upsertStudyPlan(studyPlanInputSchema.parse(raw))
  );
  ipcMain.handle('plans:delete', (_, planId: number) =>
    studyRepo.deleteStudyPlan(z.number().int().positive().parse(planId))
  );
  ipcMain.handle('recovery:generate', () => {
    const settings = settingsRepo.getAll();
    return recoveryPlanner.generateRecoveryPlan(settings.dailyGoalMinutes);
  });
  ipcMain.handle('recovery:apply', (_, items: Array<{ topicId: number; scheduledDate: string; plannedMinutes: number }>) => {
    const parsed = z
      .array(
        z.object({
          topicId: z.number().int().positive(),
          scheduledDate: dateStringSchema,
          plannedMinutes: z.number().int().min(5).max(720),
        })
      )
      .parse(items);
    for (const item of parsed) {
      studyRepo.upsertStudyPlan({
        topicId: item.topicId,
        scheduledDate: item.scheduledDate,
        plannedMinutes: item.plannedMinutes,
        notes: 'Recovered from missed schedule',
      });
    }
  });

  // Smart Study Timer & Pomodoro
  ipcMain.handle('timer:getState', () => timerService.getState());
  ipcMain.handle('timer:start', (_, raw) => timerService.startTimer(timerStartSchema.parse(raw)));
  ipcMain.handle('timer:pause', () => timerService.pauseTimer());
  ipcMain.handle('timer:resume', () => timerService.resumeTimer());
  ipcMain.handle('timer:extend', (_, raw) => {
    const { additionalMinutes } = timerExtendSchema.parse(raw);
    return timerService.extendTimer(additionalMinutes);
  });
  ipcMain.handle('timer:advancePomodoro', () => timerService.advancePomodoroPhase());
  ipcMain.handle('timer:completeTopic', () => timerService.completeTopicAndReset());
  ipcMain.handle('timer:stop', () => timerService.stopAndReset());
  ipcMain.handle('timer:logFocusAudio', (_, durationSeconds: number, topicId: number | null) => {
    const sec = z.number().int().min(1).max(43200).parse(durationSeconds);
    const topic = topicId ? studyRepo.getTopicById(topicId) : null;
    const now = new Date().toISOString();
    studyRepo.recordStudySession({
      topicId: topic?.id ?? null,
      subjectId: topic?.subjectId ?? null,
      sessionType: 'focus_45hz',
      startedAt: new Date(Date.now() - sec * 1000).toISOString(),
      endedAt: now,
      durationSeconds: sec,
      completedTopic: false,
    });
  });

  // Spaced Repetition
  ipcMain.handle('revisions:list', () => srs.listRevisions());
  ipcMain.handle('revisions:complete', (_, raw) => {
    const parsed = revisionCompleteSchema.parse(raw);
    return srs.completeRevision(parsed.revisionId, parsed.confidenceRating);
  });
  ipcMain.handle('revisions:reschedule', (_, raw) => {
    const parsed = revisionRescheduleSchema.parse(raw);
    return srs.rescheduleRevision(parsed.revisionId, parsed.newDate, parsed.shiftSubsequent);
  });

  // Exams
  ipcMain.handle('exams:list', () => studyRepo.listExams());
  ipcMain.handle('exams:upsert', (_, raw) => studyRepo.upsertExam(examInputSchema.parse(raw)));
  ipcMain.handle('exams:delete', (_, id: number) =>
    studyRepo.deleteExam(z.number().int().positive().parse(id))
  );
  ipcMain.handle('exams:prioritizedTopics', () => recoveryPlanner.getExamPrioritizedTopics());
  ipcMain.handle('exams:prepPlan', (_, examId: number) =>
    recoveryPlanner.generatePreExamRevisionPlan(z.number().int().positive().parse(examId))
  );

  // AI Assistant & Notes
  ipcMain.handle('ai:listConversations', () => aiService.listConversations());
  ipcMain.handle('ai:listMessages', (_, conversationId: number) =>
    aiService.listMessages(z.number().int().positive().parse(conversationId))
  );
  ipcMain.handle('ai:deleteConversation', (_, conversationId: number) =>
    aiService.deleteConversation(z.number().int().positive().parse(conversationId))
  );
  ipcMain.handle('ai:sendMessage', (_, raw) =>
    aiService.sendAssistantMessage(aiChatInputSchema.parse(raw))
  );
  ipcMain.handle('ai:listNotes', (_, subjectId?: number) =>
    studyRepo.listTopicNotes(subjectId !== undefined ? z.number().int().positive().parse(subjectId) : undefined)
  );
  ipcMain.handle('ai:deleteNote', (_, id: number) =>
    studyRepo.deleteTopicNote(z.number().int().positive().parse(id))
  );
  ipcMain.handle('ai:testConnection', () => aiService.testConnection());

  // Active Recall
  ipcMain.handle('quiz:generate', (_, raw) =>
    aiService.generateQuizSession(quizGenerateSchema.parse(raw))
  );
  ipcMain.handle('quiz:answer', (_, raw) =>
    aiService.submitQuizAnswer(quizAnswerSchema.parse(raw))
  );
  ipcMain.handle('quiz:listSessions', () => aiService.listQuizSessions());
  ipcMain.handle('quiz:getSession', (_, id: number) =>
    aiService.getQuizSession(z.number().int().positive().parse(id))
  );

  // Weekly Reports
  ipcMain.handle('reports:generate', (_, referenceDate?: string) =>
    aiService.generateWeeklyReport(referenceDate ? dateStringSchema.parse(referenceDate) : undefined)
  );
  ipcMain.handle('reports:list', () => aiService.listWeeklyReports());

  // Settings & Security
  ipcMain.handle('settings:get', () => settingsRepo.getAll());
  ipcMain.handle('settings:update', (_, raw) => settingsRepo.update(settingsUpdateSchema.parse(raw)));
  ipcMain.handle('security:keyStatuses', () => vault.getAllKeyStatuses());
  ipcMain.handle('security:saveKey', (_, raw) => {
    const parsed = aiKeySaveSchema.parse(raw);
    return vault.setApiKey(parsed.provider, parsed.apiKey);
  });
  ipcMain.handle('security:deleteKey', (_, provider: AiProviderType) =>
    vault.deleteApiKey(z.enum(['gemini', 'openai', 'anthropic', 'custom']).parse(provider))
  );

  // CSV Export
  ipcMain.handle('export:csv', async (_, kind: 'topics' | 'revisions' | 'sessions') => {
    const validKind = z.enum(['topics', 'revisions', 'sessions']).parse(kind);
    const win = getWindow();
    const defaultName = `studyforge-${validKind}-${toLocalDateString()}.csv`;
    const saveOpts = {
      title: 'Export STUDYFORGE Progress (CSV)',
      defaultPath: defaultName,
      filters: [{ name: 'CSV Files', extensions: ['csv'] }],
    };
    const result = win
      ? await dialog.showSaveDialog(win, saveOpts)
      : await dialog.showSaveDialog(saveOpts);

    if (result.canceled || !result.filePath) {
      return { saved: false };
    }

    const csvContent =
      validKind === 'topics'
        ? csvExport.exportTopicsCsv()
        : validKind === 'revisions'
        ? csvExport.exportRevisionsCsv()
        : csvExport.exportStudySessionsCsv();

    fs.writeFileSync(result.filePath, csvContent, 'utf8');
    return { saved: true, filePath: result.filePath };
  });
}
