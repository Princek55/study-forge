import type { DatabaseSync } from 'node:sqlite';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { z } from 'zod';
import { toLocalDateString } from '@shared/dateUtils';
import type { StudyForgeApi } from '@shared/ipc';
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
} from '@shared/schemas';
import type {
  ActiveTimerState,
  AiProviderType,
  LegacyMigrationSummary,
} from '@shared/types';
import { SettingsRepository } from '../../electron/db/repositories/settingsRepo';
import { StudyRepository } from '../../electron/db/repositories/studyRepo';
import { AiService } from '../../electron/services/aiService';
import { AnalyticsService } from '../../electron/services/analyticsService';
import { CsvExportService } from '../../electron/services/csvExportService';
import { RecoveryAndExamPlanner } from '../../electron/services/recoveryPlanner';
import type { SecureKeyVault } from '../../electron/services/secureStorage';
import { SpacedRepetitionService } from '../../electron/services/spacedRepetition';
import {
  inspectDatabaseData,
  migrateLegacyDatabaseIntoUserDb,
  SyncLocalAdapter,
} from '../../electron/services/syncLocalAdapter';
import { TimerService } from '../../electron/services/timerService';
import { exportCsvMobile } from './androidCsvExport';
import { AndroidKeyVault } from './androidKeyVault';
import { AndroidNotificationService } from './androidNotifications';
import {
  getUserDbKey,
  LEGACY_IDB_KEY,
  readDbBytes,
  runBrowserMigrations,
  WebSqliteDatabase,
} from './sqliteAdapter';

function formatTimerDoneBody(state: ActiveTimerState): string {
  return state.mode === 'pomodoro'
    ? `${state.pomodoroPhase.replace('_', ' ')} finished (${state.topicTitle})`
    : `Study timer finished for "${state.topicTitle}"`;
}

interface MobileWorkspace {
  userId: string | null;
  webDb: WebSqliteDatabase;
  db: DatabaseSync;
  settingsRepo: SettingsRepository;
  studyRepo: StudyRepository;
  srs: SpacedRepetitionService;
  timerService: TimerService;
  recoveryPlanner: RecoveryAndExamPlanner;
  analytics: AnalyticsService;
  csvExport: CsvExportService;
  aiService: AiService;
  notifications: AndroidNotificationService;
  syncAdapter: SyncLocalAdapter;
}

/**
 * Initializes the local SQLite (sql.js WASM + IndexedDB), WebCrypto key vault,
 * Capacitor LocalNotifications, and StudyForgeApi bridge on Android / Web.
 */
export async function initAndroidStudyForgeBridge(): Promise<StudyForgeApi> {
  const vault = new AndroidKeyVault();
  await vault.init();

  const openWorkspace = async (userId: string | null): Promise<MobileWorkspace> => {
    const dbKey = userId ? getUserDbKey(userId) : '__unauthenticated__.db';
    const webDb = await WebSqliteDatabase.open(dbKey);
    runBrowserMigrations(webDb);
    const db = webDb as unknown as DatabaseSync;

    await vault.setUserScope(userId);

    const settingsRepo = new SettingsRepository(db);
    const studyRepo = new StudyRepository(db);
    const srs = new SpacedRepetitionService(db);
    const timerService = new TimerService(db, studyRepo, settingsRepo, srs);
    const recoveryPlanner = new RecoveryAndExamPlanner(studyRepo);
    const analytics = new AnalyticsService(db, studyRepo, settingsRepo, srs);
    const csvExport = new CsvExportService(db, studyRepo, srs);
    const aiService = new AiService(
      db,
      vault as unknown as SecureKeyVault,
      settingsRepo,
      studyRepo,
      srs,
      analytics
    );
    const notifications = new AndroidNotificationService(settingsRepo, srs, studyRepo);
    const syncAdapter = new SyncLocalAdapter(db);

    timerService.restoreOnStartup();

    return {
      userId,
      webDb,
      db,
      settingsRepo,
      studyRepo,
      srs,
      timerService,
      recoveryPlanner,
      analytics,
      csvExport,
      aiService,
      notifications,
      syncAdapter,
    };
  };

  let ws = await openWorkspace(null);

  const updateListeners = new Set<(state: ActiveTimerState) => void>();
  const expiredListeners = new Set<(state: ActiveTimerState) => void>();
  const deepLinkListeners = new Set<(url: string) => void>();
  let pendingDeepLink: string | null = null;

  const dispatchDeepLink = (url: string) => {
    if (!url) return;
    if (deepLinkListeners.size === 0) {
      pendingDeepLink = url;
      return;
    }
    for (const cb of deepLinkListeners) cb(url);
  };

  const emitUpdate = (state: ActiveTimerState) => {
    for (const cb of updateListeners) cb(state);
  };
  const emitExpired = (state: ActiveTimerState) => {
    for (const cb of expiredListeners) cb(state);
  };

  let lastTickWallMs = Date.now();

  const syncTimerNotification = (state: ActiveTimerState) => {
    if (state.status === 'running' && state.remainingSeconds > 0) {
      void ws.notifications.scheduleTimerCompletion(
        state.remainingSeconds,
        formatTimerDoneBody(state)
      );
    } else {
      void ws.notifications.cancelTimerCompletion();
    }
  };

  const advanceTimerBy = (seconds: number, fromBackgroundResume = false) => {
    if (seconds <= 0) return;
    const { state, justExpired } = ws.timerService.tick(seconds);
    if (state.status === 'running' || justExpired) {
      emitUpdate(state);
    }
    if (justExpired) {
      void ws.notifications.cancelTimerCompletion();
      emitExpired(state);
      if (!fromBackgroundResume) {
        void ws.notifications.sendNotification(
          'STUDYFORGE — Timer Complete',
          formatTimerDoneBody(state)
        );
      }
    }
  };

  window.setInterval(() => {
    const now = Date.now();
    const deltaSec = Math.max(1, Math.round((now - lastTickWallMs) / 1000));
    lastTickWallMs = now;
    advanceTimerBy(deltaSec, false);
  }, 1000);

  window.setTimeout(() => {
    if (ws.userId) void ws.notifications.checkAndNotifyDueItems();
  }, 2500);

  window.setInterval(() => {
    if (ws.userId) void ws.notifications.checkAndNotifyDueItems();
  }, 30 * 60 * 1000);

  const handleLifecyclePause = () => {
    if (ws.userId) {
      void ws.webDb.flush();
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      handleLifecyclePause();
    } else {
      const now = Date.now();
      const deltaSec = Math.floor((now - lastTickWallMs) / 1000);
      lastTickWallMs = now;
      if (deltaSec >= 2) {
        advanceTimerBy(deltaSec, true);
      }
    }
  });

  window.addEventListener('pagehide', handleLifecyclePause);

  if (Capacitor.isNativePlatform()) {
    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        handleLifecyclePause();
      } else {
        const now = Date.now();
        const deltaSec = Math.floor((now - lastTickWallMs) / 1000);
        lastTickWallMs = now;
        if (deltaSec >= 2) {
          advanceTimerBy(deltaSec, true);
        }
      }
    });

    void CapApp.addListener('appUrlOpen', ({ url }) => {
      if (url) {
        if (url.toLowerCase().startsWith('com.studyforge.app://')) {
          void Browser.close().catch(() => {
            // Browser tab may already be closed
          });
        }
        dispatchDeepLink(url);
      }
    });

    void CapApp.getLaunchUrl()
      .then((res) => {
        if (res?.url && res.url.toLowerCase().startsWith('com.studyforge.app://')) {
          dispatchDeepLink(res.url);
        }
      })
      .catch(() => {
        // Ignore launch URL lookup failures on unsupported platforms
      });
  }

  const switchUserWorkspace = async (userId: string | null): Promise<void> => {
    if (ws.userId === userId) return;
    if (ws.timerService.getState().status === 'running') {
      ws.timerService.pauseTimer();
    }
    if (ws.userId) {
      await ws.webDb.flush();
    }
    ws.webDb.close();
    ws = await openWorkspace(userId);
    emitUpdate(ws.timerService.getState());
  };

  const inspectLegacyData = async (): Promise<LegacyMigrationSummary> => {
    const legacyBytes = await readDbBytes(LEGACY_IDB_KEY);
    if (!legacyBytes) {
      return {
        hasLegacyData: false,
        alreadyMigrated: false,
        subjectsCount: 0,
        topicsCount: 0,
        sessionsCount: 0,
        revisionsCount: 0,
        examsCount: 0,
        notesCount: 0,
      };
    }
    const legacyWebDb = await WebSqliteDatabase.open(LEGACY_IDB_KEY);
    try {
      runBrowserMigrations(legacyWebDb);
      return inspectDatabaseData(legacyWebDb as unknown as DatabaseSync);
    } finally {
      legacyWebDb.close();
    }
  };

  const migrateLegacyDataToCurrentUser = async (): Promise<LegacyMigrationSummary> => {
    if (!ws.userId) {
      throw new Error('Sign in before migrating local data.');
    }
    const legacyBytes = await readDbBytes(LEGACY_IDB_KEY);
    if (!legacyBytes) {
      return inspectLegacyData();
    }
    const legacyWebDb = await WebSqliteDatabase.open(LEGACY_IDB_KEY);
    try {
      runBrowserMigrations(legacyWebDb);
      const res = migrateLegacyDatabaseIntoUserDb(
        legacyWebDb as unknown as DatabaseSync,
        ws.db
      );
      await legacyWebDb.flush();
      await ws.webDb.flush();
      return res;
    } finally {
      legacyWebDb.close();
    }
  };

  const dismissLegacyMigrationPrompt = async (): Promise<void> => {
    const legacyBytes = await readDbBytes(LEGACY_IDB_KEY);
    if (!legacyBytes) return;
    const legacyWebDb = await WebSqliteDatabase.open(LEGACY_IDB_KEY);
    try {
      runBrowserMigrations(legacyWebDb);
      new SyncLocalAdapter(legacyWebDb as unknown as DatabaseSync).setStateValue(
        'legacy_migrated',
        '1'
      );
      await legacyWebDb.flush();
    } finally {
      legacyWebDb.close();
    }
  };

  const api: StudyForgeApi = {
    getDashboardSummary: async () => ws.analytics.getDashboardSummary(),
    getConsistencyHeatmap: async (daysCount) =>
      ws.analytics.getConsistencyHeatmap(typeof daysCount === 'number' && daysCount > 0 ? daysCount : 364),
    getDayInspector: async (date) => ws.analytics.getDayInspectorDetail(dateStringSchema.parse(date)),
    globalSearch: async (query) => ws.studyRepo.globalSearch(z.string().max(120).parse(query)),

    listSubjects: async () => ws.studyRepo.listSubjectsWithStats(),
    upsertSubject: async (input) => ws.studyRepo.upsertSubject(subjectInputSchema.parse(input)),
    deleteSubject: async (id) => ws.studyRepo.deleteSubject(z.number().int().positive().parse(id)),

    listTopics: async (filters) => ws.studyRepo.listTopics(filters),
    upsertTopic: async (input) => {
      const parsed = topicInputSchema.parse(input);
      const saved = ws.studyRepo.upsertTopic(parsed);
      if (saved.status === 'completed') {
        ws.srs.completeTopicAndScheduleRevisions(saved.id, toLocalDateString());
      }
      return saved;
    },
    completeTopic: async (topicId) =>
      ws.srs.completeTopicAndScheduleRevisions(z.number().int().positive().parse(topicId)),
    reorderTopics: async (subjectId, orderedIds) =>
      ws.studyRepo.reorderTopics(
        z.number().int().positive().parse(subjectId),
        z.array(z.number().int().positive()).parse(orderedIds)
      ),
    deleteTopic: async (id) => ws.studyRepo.deleteTopic(z.number().int().positive().parse(id)),

    listStudyPlans: async (startDate, endDate) =>
      ws.studyRepo.listStudyPlansForRange(
        dateStringSchema.parse(startDate),
        dateStringSchema.parse(endDate)
      ),
    upsertStudyPlan: async (input) => ws.studyRepo.upsertStudyPlan(studyPlanInputSchema.parse(input)),
    deleteStudyPlan: async (planId) =>
      ws.studyRepo.deleteStudyPlan(z.number().int().positive().parse(planId)),
    generateRecoveryPlan: async () => {
      const settings = ws.settingsRepo.getAll();
      return ws.recoveryPlanner.generateRecoveryPlan(settings.dailyGoalMinutes);
    },
    applyRecoveryPlan: async (items) => {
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
    },

    getTimerState: async () => ws.timerService.getState(),
    startTimer: async (input) => {
      lastTickWallMs = Date.now();
      const state = ws.timerService.startTimer(timerStartSchema.parse(input));
      syncTimerNotification(state);
      return state;
    },
    pauseTimer: async () => {
      const state = ws.timerService.pauseTimer();
      syncTimerNotification(state);
      return state;
    },
    resumeTimer: async () => {
      lastTickWallMs = Date.now();
      const state = ws.timerService.resumeTimer();
      syncTimerNotification(state);
      return state;
    },
    extendTimer: async (additionalMinutes) => {
      lastTickWallMs = Date.now();
      const { additionalMinutes: mins } = timerExtendSchema.parse({ additionalMinutes });
      const state = ws.timerService.extendTimer(mins);
      syncTimerNotification(state);
      return state;
    },
    advancePomodoroPhase: async () => {
      lastTickWallMs = Date.now();
      const state = ws.timerService.advancePomodoroPhase();
      syncTimerNotification(state);
      return state;
    },
    completeTimerTopic: async () => {
      const res = ws.timerService.completeTopicAndReset();
      syncTimerNotification(res.timer);
      return res;
    },
    stopTimer: async () => {
      const state = ws.timerService.stopAndReset();
      syncTimerNotification(state);
      return state;
    },
    logFocusAudioSession: async (durationSeconds, topicId) => {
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
    },
    onTimerUpdate: (cb) => {
      updateListeners.add(cb);
      return () => updateListeners.delete(cb);
    },
    onTimerExpired: (cb) => {
      expiredListeners.add(cb);
      return () => expiredListeners.delete(cb);
    },

    listRevisions: async () => ws.srs.listRevisions(),
    completeRevision: async (revisionId, confidenceRating) => {
      const parsed = revisionCompleteSchema.parse({ revisionId, confidenceRating });
      return ws.srs.completeRevision(parsed.revisionId, parsed.confidenceRating);
    },
    rescheduleRevision: async (revisionId, newDate, shiftSubsequent = true) => {
      const parsed = revisionRescheduleSchema.parse({ revisionId, newDate, shiftSubsequent });
      return ws.srs.rescheduleRevision(parsed.revisionId, parsed.newDate, parsed.shiftSubsequent);
    },

    listExams: async () => ws.studyRepo.listExams(),
    upsertExam: async (input) => ws.studyRepo.upsertExam(examInputSchema.parse(input)),
    deleteExam: async (id) => ws.studyRepo.deleteExam(z.number().int().positive().parse(id)),
    getExamPrioritizedTopics: async () => ws.recoveryPlanner.getExamPrioritizedTopics(),
    generateExamPrepPlan: async (examId) =>
      ws.recoveryPlanner.generatePreExamRevisionPlan(z.number().int().positive().parse(examId)),

    listAiConversations: async () => ws.aiService.listConversations(),
    listAiMessages: async (conversationId) =>
      ws.aiService.listMessages(z.number().int().positive().parse(conversationId)),
    deleteAiConversation: async (conversationId) =>
      ws.aiService.deleteConversation(z.number().int().positive().parse(conversationId)),
    sendAiMessage: async (input) => ws.aiService.sendAssistantMessage(aiChatInputSchema.parse(input)),
    listTopicNotes: async (subjectId) =>
      ws.studyRepo.listTopicNotes(
        subjectId !== undefined ? z.number().int().positive().parse(subjectId) : undefined
      ),
    deleteTopicNote: async (id) => ws.studyRepo.deleteTopicNote(z.number().int().positive().parse(id)),
    testAiConnection: async () => ws.aiService.testConnection(),

    generateQuizSession: async (input) =>
      ws.aiService.generateQuizSession(quizGenerateSchema.parse(input)),
    submitQuizAnswer: async (input) => ws.aiService.submitQuizAnswer(quizAnswerSchema.parse(input)),
    listQuizSessions: async () => ws.aiService.listQuizSessions(),
    getQuizSession: async (id) => ws.aiService.getQuizSession(z.number().int().positive().parse(id)),

    generateWeeklyReport: async (referenceDate) =>
      ws.aiService.generateWeeklyReport(referenceDate ? dateStringSchema.parse(referenceDate) : undefined),
    listWeeklyReports: async () => ws.aiService.listWeeklyReports(),

    getSettings: async () => ws.settingsRepo.getAll(),
    updateSettings: async (patch) => ws.settingsRepo.update(settingsUpdateSchema.parse(patch)),
    getApiKeyStatuses: async () => vault.getAllKeyStatuses(),
    saveApiKey: async (provider, apiKey) => {
      const parsed = aiKeySaveSchema.parse({ provider, apiKey });
      return vault.setApiKey(parsed.provider, parsed.apiKey);
    },
    deleteApiKey: async (provider: AiProviderType) =>
      vault.deleteApiKey(z.enum(['gemini', 'openai', 'anthropic', 'custom']).parse(provider)),
    exportCsv: async (kind) => {
      const validKind = z.enum(['topics', 'revisions', 'sessions']).parse(kind);
      const fileName = `studyforge-${validKind}-${toLocalDateString()}.csv`;
      const csvContent =
        validKind === 'topics'
          ? ws.csvExport.exportTopicsCsv()
          : validKind === 'revisions'
          ? ws.csvExport.exportRevisionsCsv()
          : ws.csvExport.exportStudySessionsCsv();
      return exportCsvMobile(fileName, csvContent);
    },

    switchUserWorkspace,
    inspectLegacyData,
    migrateLegacyDataToCurrentUser,
    dismissLegacyMigrationPrompt,
    syncGetOutbox: async () => ws.syncAdapter.getOutboxPayloads(),
    syncAckOutbox: async (items) => {
      ws.syncAdapter.ackOutbox(items);
      if (ws.userId) await ws.webDb.flush();
    },
    syncApplyRemoteBatch: async (records) => {
      const res = ws.syncAdapter.applyRemoteBatch(records);
      if (ws.userId) await ws.webDb.flush();
      return res;
    },
    syncGetCursor: async () => ws.syncAdapter.getCursor(),
    syncSetCursor: async (cursor) => {
      ws.syncAdapter.setCursor(cursor);
      if (ws.userId) await ws.webDb.flush();
    },
    syncQueueAllLocalForUpload: async () => {
      const count = ws.syncAdapter.queueAllLocalForUpload();
      if (ws.userId) await ws.webDb.flush();
      return count;
    },
    openExternalUrl: async (url) => {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Only http:// and https:// URLs can be opened externally.');
      }
      if (Capacitor.isNativePlatform()) {
        await Browser.open({ url: parsed.toString() });
      } else {
        window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
      }
    },
    onAuthDeepLink: (cb) => {
      deepLinkListeners.add(cb);
      if (pendingDeepLink) {
        const queued = pendingDeepLink;
        pendingDeepLink = null;
        cb(queued);
      }
      return () => deepLinkListeners.delete(cb);
    },
  };

  return api;
}
