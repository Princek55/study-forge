import fs from 'node:fs';
import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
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
import {
  AiProviderType,
  LegacyMigrationSummary,
  SyncOutboxPayload,
  SyncTableName,
} from '../../shared/types';
import { toLocalDateString } from '../../shared/dateUtils';
import { SettingsRepository } from '../db/repositories/settingsRepo';
import { StudyRepository } from '../db/repositories/studyRepo';
import { AiService } from '../services/aiService';
import { AnalyticsService } from '../services/analyticsService';
import { CsvExportService } from '../services/csvExportService';
import { RecoveryAndExamPlanner } from '../services/recoveryPlanner';
import { SecureKeyVault } from '../services/secureStorage';
import { SpacedRepetitionService } from '../services/spacedRepetition';
import { SyncLocalAdapter } from '../services/syncLocalAdapter';
import { TimerService } from '../services/timerService';

export interface WorkspaceServices {
  studyRepo: StudyRepository;
  settingsRepo: SettingsRepository;
  srs: SpacedRepetitionService;
  timerService: TimerService;
  recoveryPlanner: RecoveryAndExamPlanner;
  analytics: AnalyticsService;
  csvExport: CsvExportService;
  vault: SecureKeyVault;
  aiService: AiService;
  syncAdapter: SyncLocalAdapter;
}

export interface HandlerRegistryDeps {
  getWorkspace: () => WorkspaceServices;
  getWindow: () => BrowserWindow | null;
  switchUserWorkspace: (userId: string | null) => Promise<void>;
  inspectLegacyData: () => Promise<LegacyMigrationSummary>;
  migrateLegacyDataToCurrentUser: () => Promise<LegacyMigrationSummary>;
  dismissLegacyMigrationPrompt: () => Promise<void>;
}

export function registerIpcHandlers(deps: HandlerRegistryDeps): void {
  const {
    getWorkspace,
    getWindow,
    switchUserWorkspace,
    inspectLegacyData,
    migrateLegacyDataToCurrentUser,
    dismissLegacyMigrationPrompt,
  } = deps;

  // Dashboard & Search
  ipcMain.handle('dashboard:summary', () => getWorkspace().analytics.getDashboardSummary());
  ipcMain.handle('analytics:heatmap', (_, daysCount?: number) =>
    getWorkspace().analytics.getConsistencyHeatmap(
      typeof daysCount === 'number' && daysCount > 0 ? daysCount : 364
    )
  );
  ipcMain.handle('analytics:dayInspector', (_, date: string) => {
    const validDate = dateStringSchema.parse(date);
    return getWorkspace().analytics.getDayInspectorDetail(validDate);
  });
  ipcMain.handle('search:global', (_, query: string) =>
    getWorkspace().studyRepo.globalSearch(z.string().max(120).parse(query))
  );

  // Subjects & Topics
  ipcMain.handle('subjects:list', () => getWorkspace().studyRepo.listSubjectsWithStats());
  ipcMain.handle('subjects:upsert', (_, raw) =>
    getWorkspace().studyRepo.upsertSubject(subjectInputSchema.parse(raw))
  );
  ipcMain.handle('subjects:delete', (_, id: number) =>
    getWorkspace().studyRepo.deleteSubject(z.number().int().positive().parse(id))
  );

  ipcMain.handle(
    'topics:list',
    (_, filters?: { subjectId?: number; status?: 'pending' | 'in_progress' | 'completed' }) =>
      getWorkspace().studyRepo.listTopics(filters)
  );
  ipcMain.handle('topics:upsert', (_, raw) => {
    const ws = getWorkspace();
    const parsed = topicInputSchema.parse(raw);
    const saved = ws.studyRepo.upsertTopic(parsed);
    if (saved.status === 'completed') {
      ws.srs.completeTopicAndScheduleRevisions(saved.id, toLocalDateString());
    }
    return saved;
  });
  ipcMain.handle('topics:complete', (_, topicId: number) =>
    getWorkspace().srs.completeTopicAndScheduleRevisions(z.number().int().positive().parse(topicId))
  );
  ipcMain.handle('topics:reorder', (_, subjectId: number, orderedIds: number[]) =>
    getWorkspace().studyRepo.reorderTopics(
      z.number().int().positive().parse(subjectId),
      z.array(z.number().int().positive()).parse(orderedIds)
    )
  );
  ipcMain.handle('topics:delete', (_, id: number) =>
    getWorkspace().studyRepo.deleteTopic(z.number().int().positive().parse(id))
  );

  // Study Plans & Recovery
  ipcMain.handle('plans:list', (_, startDate: string, endDate: string) =>
    getWorkspace().studyRepo.listStudyPlansForRange(
      dateStringSchema.parse(startDate),
      dateStringSchema.parse(endDate)
    )
  );
  ipcMain.handle('plans:upsert', (_, raw) =>
    getWorkspace().studyRepo.upsertStudyPlan(studyPlanInputSchema.parse(raw))
  );
  ipcMain.handle('plans:delete', (_, planId: number) =>
    getWorkspace().studyRepo.deleteStudyPlan(z.number().int().positive().parse(planId))
  );
  ipcMain.handle('recovery:generate', () => {
    const ws = getWorkspace();
    const settings = ws.settingsRepo.getAll();
    return ws.recoveryPlanner.generateRecoveryPlan(settings.dailyGoalMinutes);
  });
  ipcMain.handle(
    'recovery:apply',
    (_, items: Array<{ topicId: number; scheduledDate: string; plannedMinutes: number }>) => {
      const ws = getWorkspace();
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
        ws.studyRepo.upsertStudyPlan({
          topicId: item.topicId,
          scheduledDate: item.scheduledDate,
          plannedMinutes: item.plannedMinutes,
          notes: 'Recovered from missed schedule',
        });
      }
    }
  );

  // Smart Study Timer & Pomodoro
  ipcMain.handle('timer:getState', () => getWorkspace().timerService.getState());
  ipcMain.handle('timer:start', (_, raw) =>
    getWorkspace().timerService.startTimer(timerStartSchema.parse(raw))
  );
  ipcMain.handle('timer:pause', () => getWorkspace().timerService.pauseTimer());
  ipcMain.handle('timer:resume', () => getWorkspace().timerService.resumeTimer());
  ipcMain.handle('timer:extend', (_, raw) => {
    const { additionalMinutes } = timerExtendSchema.parse(raw);
    return getWorkspace().timerService.extendTimer(additionalMinutes);
  });
  ipcMain.handle('timer:advancePomodoro', () => getWorkspace().timerService.advancePomodoroPhase());
  ipcMain.handle('timer:completeTopic', () => getWorkspace().timerService.completeTopicAndReset());
  ipcMain.handle('timer:stop', () => getWorkspace().timerService.stopAndReset());
  ipcMain.handle('timer:logFocusAudioSession', (_, durationSeconds: number, topicId: number | null) => {
    const ws = getWorkspace();
    const sec = z.number().int().min(1).max(43200).parse(durationSeconds);
    const topic = topicId ? ws.studyRepo.getTopicById(topicId) : null;
    const now = new Date().toISOString();
    ws.studyRepo.recordStudySession({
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
  ipcMain.handle('revisions:list', () => getWorkspace().srs.listRevisions());
  ipcMain.handle('revisions:complete', (_, raw) => {
    const parsed = revisionCompleteSchema.parse(raw);
    return getWorkspace().srs.completeRevision(parsed.revisionId, parsed.confidenceRating);
  });
  ipcMain.handle('revisions:reschedule', (_, raw) => {
    const parsed = revisionRescheduleSchema.parse(raw);
    return getWorkspace().srs.rescheduleRevision(
      parsed.revisionId,
      parsed.newDate,
      parsed.shiftSubsequent
    );
  });

  // Exams
  ipcMain.handle('exams:list', () => getWorkspace().studyRepo.listExams());
  ipcMain.handle('exams:upsert', (_, raw) =>
    getWorkspace().studyRepo.upsertExam(examInputSchema.parse(raw))
  );
  ipcMain.handle('exams:delete', (_, id: number) =>
    getWorkspace().studyRepo.deleteExam(z.number().int().positive().parse(id))
  );
  ipcMain.handle('exams:prioritizedTopics', () =>
    getWorkspace().recoveryPlanner.getExamPrioritizedTopics()
  );
  ipcMain.handle('exams:prepPlan', (_, examId: number) =>
    getWorkspace().recoveryPlanner.generatePreExamRevisionPlan(z.number().int().positive().parse(examId))
  );

  // AI Assistant & Notes
  ipcMain.handle('ai:listConversations', () => getWorkspace().aiService.listConversations());
  ipcMain.handle('ai:listMessages', (_, conversationId: number) =>
    getWorkspace().aiService.listMessages(z.number().int().positive().parse(conversationId))
  );
  ipcMain.handle('ai:deleteConversation', (_, conversationId: number) =>
    getWorkspace().aiService.deleteConversation(z.number().int().positive().parse(conversationId))
  );
  ipcMain.handle('ai:sendMessage', (_, raw) =>
    getWorkspace().aiService.sendAssistantMessage(aiChatInputSchema.parse(raw))
  );
  ipcMain.handle('ai:listNotes', (_, subjectId?: number) =>
    getWorkspace().studyRepo.listTopicNotes(
      subjectId !== undefined ? z.number().int().positive().parse(subjectId) : undefined
    )
  );
  ipcMain.handle('ai:deleteNote', (_, id: number) =>
    getWorkspace().studyRepo.deleteTopicNote(z.number().int().positive().parse(id))
  );
  ipcMain.handle('ai:testConnection', () => getWorkspace().aiService.testConnection());

  // Active Recall
  ipcMain.handle('quiz:generate', (_, raw) =>
    getWorkspace().aiService.generateQuizSession(quizGenerateSchema.parse(raw))
  );
  ipcMain.handle('quiz:answer', (_, raw) =>
    getWorkspace().aiService.submitQuizAnswer(quizAnswerSchema.parse(raw))
  );
  ipcMain.handle('quiz:listSessions', () => getWorkspace().aiService.listQuizSessions());
  ipcMain.handle('quiz:getSession', (_, id: number) =>
    getWorkspace().aiService.getQuizSession(z.number().int().positive().parse(id))
  );

  // Weekly Reports
  ipcMain.handle('reports:generate', (_, referenceDate?: string) =>
    getWorkspace().aiService.generateWeeklyReport(
      referenceDate ? dateStringSchema.parse(referenceDate) : undefined
    )
  );
  ipcMain.handle('reports:list', () => getWorkspace().aiService.listWeeklyReports());

  // Settings & Security
  ipcMain.handle('settings:get', () => getWorkspace().settingsRepo.getAll());
  ipcMain.handle('settings:update', (_, raw) =>
    getWorkspace().settingsRepo.update(settingsUpdateSchema.parse(raw))
  );
  ipcMain.handle('security:keyStatuses', () => getWorkspace().vault.getAllKeyStatuses());
  ipcMain.handle('security:saveKey', (_, raw) => {
    const parsed = aiKeySaveSchema.parse(raw);
    return getWorkspace().vault.setApiKey(parsed.provider, parsed.apiKey);
  });
  ipcMain.handle('security:deleteKey', (_, provider: AiProviderType) =>
    getWorkspace().vault.deleteApiKey(
      z.enum(['gemini', 'openai', 'anthropic', 'custom']).parse(provider)
    )
  );

  // CSV Export
  ipcMain.handle('export:csv', async (_, kind: 'topics' | 'revisions' | 'sessions') => {
    const ws = getWorkspace();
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
        ? ws.csvExport.exportTopicsCsv()
        : validKind === 'revisions'
        ? ws.csvExport.exportRevisionsCsv()
        : ws.csvExport.exportStudySessionsCsv();

    fs.writeFileSync(result.filePath, csvContent, 'utf8');
    return { saved: true, filePath: result.filePath };
  });

  // Multi-user Workspace & Cloud Sync
  ipcMain.handle('workspace:switchUser', (_, userId: string | null) =>
    switchUserWorkspace(userId ? z.string().min(1).max(128).parse(userId) : null)
  );
  ipcMain.handle('workspace:inspectLegacy', () => inspectLegacyData());
  ipcMain.handle('workspace:migrateLegacy', () => migrateLegacyDataToCurrentUser());
  ipcMain.handle('workspace:dismissLegacy', () => dismissLegacyMigrationPrompt());

  ipcMain.handle('sync:getOutbox', () => getWorkspace().syncAdapter.getOutboxPayloads());
  ipcMain.handle(
    'sync:ackOutbox',
    (_, items: Array<{ tableName: SyncTableName; syncId: string; queuedAt: string }>) =>
      getWorkspace().syncAdapter.ackOutbox(items)
  );
  ipcMain.handle('sync:applyRemoteBatch', (_, records: SyncOutboxPayload[]) =>
    getWorkspace().syncAdapter.applyRemoteBatch(records)
  );
  ipcMain.handle('sync:getCursor', () => getWorkspace().syncAdapter.getCursor());
  ipcMain.handle('sync:setCursor', (_, cursor: string) =>
    getWorkspace().syncAdapter.setCursor(z.string().min(1).parse(cursor))
  );
  ipcMain.handle('sync:queueAllLocal', () =>
    getWorkspace().syncAdapter.queueAllLocalForUpload()
  );
  ipcMain.handle('shell:openExternal', async (_, rawUrl: string) => {
    const validated = z.string().url().max(4096).parse(rawUrl);
    const parsed = new URL(validated);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Only http:// and https:// URLs can be opened externally.');
    }
    await shell.openExternal(parsed.toString());
  });
}
