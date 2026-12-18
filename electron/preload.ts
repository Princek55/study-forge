import { contextBridge, ipcRenderer } from 'electron';
import type { StudyForgeApi } from '../shared/ipc';
import type { ActiveTimerState } from '../shared/types';

const api: StudyForgeApi = {
  getDashboardSummary: () => ipcRenderer.invoke('dashboard:summary'),
  getConsistencyHeatmap: (daysCount) => ipcRenderer.invoke('analytics:heatmap', daysCount),
  getDayInspector: (date) => ipcRenderer.invoke('analytics:dayInspector', date),
  globalSearch: (query) => ipcRenderer.invoke('search:global', query),

  listSubjects: () => ipcRenderer.invoke('subjects:list'),
  upsertSubject: (input) => ipcRenderer.invoke('subjects:upsert', input),
  deleteSubject: (id) => ipcRenderer.invoke('subjects:delete', id),

  listTopics: (filters) => ipcRenderer.invoke('topics:list', filters),
  upsertTopic: (input) => ipcRenderer.invoke('topics:upsert', input),
  completeTopic: (topicId) => ipcRenderer.invoke('topics:complete', topicId),
  reorderTopics: (subjectId, orderedTopicIds) => ipcRenderer.invoke('topics:reorder', subjectId, orderedTopicIds),
  deleteTopic: (id) => ipcRenderer.invoke('topics:delete', id),

  listStudyPlans: (startDate, endDate) => ipcRenderer.invoke('plans:list', startDate, endDate),
  upsertStudyPlan: (input) => ipcRenderer.invoke('plans:upsert', input),
  deleteStudyPlan: (planId) => ipcRenderer.invoke('plans:delete', planId),
  generateRecoveryPlan: () => ipcRenderer.invoke('recovery:generate'),
  applyRecoveryPlan: (items) => ipcRenderer.invoke('recovery:apply', items),

  getTimerState: () => ipcRenderer.invoke('timer:getState'),
  startTimer: (input) => ipcRenderer.invoke('timer:start', input),
  pauseTimer: () => ipcRenderer.invoke('timer:pause'),
  resumeTimer: () => ipcRenderer.invoke('timer:resume'),
  extendTimer: (additionalMinutes) => ipcRenderer.invoke('timer:extend', { additionalMinutes }),
  advancePomodoroPhase: () => ipcRenderer.invoke('timer:advancePomodoro'),
  completeTimerTopic: () => ipcRenderer.invoke('timer:completeTopic'),
  stopTimer: () => ipcRenderer.invoke('timer:stop'),
  logFocusAudioSession: (durationSeconds, topicId) =>
    ipcRenderer.invoke('timer:logFocusAudioSession', durationSeconds, topicId),

  onTimerUpdate: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, state: ActiveTimerState) => cb(state);
    ipcRenderer.on('timer:update', listener);
    return () => ipcRenderer.removeListener('timer:update', listener);
  },
  onTimerExpired: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, state: ActiveTimerState) => cb(state);
    ipcRenderer.on('timer:expired', listener);
    return () => ipcRenderer.removeListener('timer:expired', listener);
  },

  listRevisions: () => ipcRenderer.invoke('revisions:list'),
  completeRevision: (revisionId, confidenceRating) =>
    ipcRenderer.invoke('revisions:complete', { revisionId, confidenceRating }),
  rescheduleRevision: (revisionId, newDate, shiftSubsequent = true) =>
    ipcRenderer.invoke('revisions:reschedule', { revisionId, newDate, shiftSubsequent }),

  listExams: () => ipcRenderer.invoke('exams:list'),
  upsertExam: (input) => ipcRenderer.invoke('exams:upsert', input),
  deleteExam: (id) => ipcRenderer.invoke('exams:delete', id),
  getExamPrioritizedTopics: () => ipcRenderer.invoke('exams:prioritizedTopics'),
  generateExamPrepPlan: (examId) => ipcRenderer.invoke('exams:prepPlan', examId),

  listAiConversations: () => ipcRenderer.invoke('ai:listConversations'),
  listAiMessages: (conversationId) => ipcRenderer.invoke('ai:listMessages', conversationId),
  deleteAiConversation: (conversationId) => ipcRenderer.invoke('ai:deleteConversation', conversationId),
  sendAiMessage: (input) => ipcRenderer.invoke('ai:sendMessage', input),
  listTopicNotes: (subjectId) => ipcRenderer.invoke('ai:listNotes', subjectId),
  deleteTopicNote: (id) => ipcRenderer.invoke('ai:deleteNote', id),
  testAiConnection: () => ipcRenderer.invoke('ai:testConnection'),

  generateQuizSession: (input) => ipcRenderer.invoke('quiz:generate', input),
  submitQuizAnswer: (input) => ipcRenderer.invoke('quiz:answer', input),
  listQuizSessions: () => ipcRenderer.invoke('quiz:listSessions'),
  getQuizSession: (id) => ipcRenderer.invoke('quiz:getSession', id),

  generateWeeklyReport: (referenceDate) => ipcRenderer.invoke('reports:generate', referenceDate),
  listWeeklyReports: () => ipcRenderer.invoke('reports:list'),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  getApiKeyStatuses: () => ipcRenderer.invoke('security:keyStatuses'),
  saveApiKey: (provider, apiKey) => ipcRenderer.invoke('security:saveKey', { provider, apiKey }),
  deleteApiKey: (provider) => ipcRenderer.invoke('security:deleteKey', provider),
  exportCsv: (kind) => ipcRenderer.invoke('export:csv', kind),

  switchUserWorkspace: (userId) => ipcRenderer.invoke('workspace:switchUser', userId),
  inspectLegacyData: () => ipcRenderer.invoke('workspace:inspectLegacy'),
  migrateLegacyDataToCurrentUser: () => ipcRenderer.invoke('workspace:migrateLegacy'),
  dismissLegacyMigrationPrompt: () => ipcRenderer.invoke('workspace:dismissLegacy'),
  syncGetOutbox: () => ipcRenderer.invoke('sync:getOutbox'),
  syncAckOutbox: (items) => ipcRenderer.invoke('sync:ackOutbox', items),
  syncApplyRemoteBatch: (records) => ipcRenderer.invoke('sync:applyRemoteBatch', records),
  syncGetCursor: () => ipcRenderer.invoke('sync:getCursor'),
  syncSetCursor: (cursor) => ipcRenderer.invoke('sync:setCursor', cursor),
  syncQueueAllLocalForUpload: () => ipcRenderer.invoke('sync:queueAllLocal'),
  openExternalUrl: (url) => ipcRenderer.invoke('shell:openExternal', url),
  onAuthDeepLink: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, url: string) => cb(url);
    ipcRenderer.on('auth:deepLink', listener);
    return () => ipcRenderer.removeListener('auth:deepLink', listener);
  },
};

contextBridge.exposeInMainWorld('studyforge', api);
