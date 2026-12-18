import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { app, BrowserWindow, Menu, shell } from 'electron';
import type { LegacyMigrationSummary } from '../shared/types';
import { openDatabase } from './db/connection';
import { runMigrations } from './db/migrator';
import { SettingsRepository } from './db/repositories/settingsRepo';
import { StudyRepository } from './db/repositories/studyRepo';
import { registerIpcHandlers, type WorkspaceServices } from './ipc/registerHandlers';
import { AiService } from './services/aiService';
import { AnalyticsService } from './services/analyticsService';
import { CsvExportService } from './services/csvExportService';
import { NotificationService } from './services/notificationService';
import { RecoveryAndExamPlanner } from './services/recoveryPlanner';
import { SecureKeyVault } from './services/secureStorage';
import { SpacedRepetitionService } from './services/spacedRepetition';
import {
  inspectDatabaseData,
  migrateLegacyDatabaseIntoUserDb,
  SyncLocalAdapter,
} from './services/syncLocalAdapter';
import { TimerService } from './services/timerService';

interface ActiveWorkspace extends WorkspaceServices {
  db: DatabaseSync;
  notifications: NotificationService;
  userId: string | null;
}

let mainWindow: BrowserWindow | null = null;
let pendingDeepLink: string | null = null;
let timerInterval: NodeJS.Timeout | null = null;
let reminderInterval: NodeJS.Timeout | null = null;
let activeWorkspace: ActiveWorkspace | null = null;
let dataDir = '';

function extractDeepLinkArg(argv: string[]): string | null {
  for (const raw of argv) {
    const cleaned = raw.trim().replace(/^"+|"+$/g, '');
    if (cleaned.toLowerCase().startsWith('studyforge://')) {
      return cleaned;
    }
  }
  return null;
}

function deliverDeepLink(url: string): void {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isLoading()) {
    pendingDeepLink = url;
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
  mainWindow.webContents.send('auth:deepLink', url);
}

function resolveIconPath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'build', 'icon.png'),
    path.join(__dirname, '..', '..', 'build', 'icon.png'),
    path.join(process.resourcesPath ?? '', 'icon.png'),
  ];
  return candidates[0];
}

function getUserDbPath(userId: string | null): string {
  if (!userId) return ':memory:';
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(dataDir, 'users', `studyforge-${safe}.db`);
}

function createWorkspace(userId: string | null): ActiveWorkspace {
  const dbPath = getUserDbPath(userId);
  const db = openDatabase(dbPath);
  runMigrations(db);

  const settingsRepo = new SettingsRepository(db);
  const studyRepo = new StudyRepository(db);
  const srs = new SpacedRepetitionService(db);
  const timerService = new TimerService(db, studyRepo, settingsRepo, srs);
  const recoveryPlanner = new RecoveryAndExamPlanner(studyRepo);
  const analytics = new AnalyticsService(db, studyRepo, settingsRepo, srs);
  const csvExport = new CsvExportService(db, studyRepo, srs);
  const vault = new SecureKeyVault(dataDir, userId);
  const aiService = new AiService(db, vault, settingsRepo, studyRepo, srs, analytics);
  const notifications = new NotificationService(settingsRepo, srs, studyRepo);
  const syncAdapter = new SyncLocalAdapter(db);

  timerService.restoreOnStartup();

  return {
    db,
    userId,
    studyRepo,
    settingsRepo,
    srs,
    timerService,
    recoveryPlanner,
    analytics,
    csvExport,
    vault,
    aiService,
    notifications,
    syncAdapter,
  };
}

async function switchUserWorkspace(userId: string | null): Promise<void> {
  if (activeWorkspace && activeWorkspace.userId === userId) {
    return;
  }

  if (activeWorkspace) {
    try {
      const current = activeWorkspace.timerService.getState();
      if (current.status === 'running') {
        activeWorkspace.timerService.pauseTimer();
      }
      activeWorkspace.db.close();
    } catch {
      // ignore close errors on switch
    }
  }

  activeWorkspace = createWorkspace(userId);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('timer:update', activeWorkspace.timerService.getState());
  }
}

async function inspectLegacyData(): Promise<LegacyMigrationSummary> {
  const legacyPath = path.join(dataDir, 'studyforge.db');
  if (!fs.existsSync(legacyPath)) {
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
  const legacyDb = openDatabase(legacyPath);
  try {
    runMigrations(legacyDb);
    return inspectDatabaseData(legacyDb);
  } finally {
    legacyDb.close();
  }
}

async function migrateLegacyDataToCurrentUser(): Promise<LegacyMigrationSummary> {
  if (!activeWorkspace || !activeWorkspace.userId) {
    throw new Error('Sign in before migrating local data.');
  }
  const legacyPath = path.join(dataDir, 'studyforge.db');
  if (!fs.existsSync(legacyPath)) {
    return inspectLegacyData();
  }
  const legacyDb = openDatabase(legacyPath);
  try {
    runMigrations(legacyDb);
    return migrateLegacyDatabaseIntoUserDb(legacyDb, activeWorkspace.db);
  } finally {
    legacyDb.close();
  }
}

async function dismissLegacyMigrationPrompt(): Promise<void> {
  const legacyPath = path.join(dataDir, 'studyforge.db');
  if (!fs.existsSync(legacyPath)) return;
  const legacyDb = openDatabase(legacyPath);
  try {
    runMigrations(legacyDb);
    new SyncLocalAdapter(legacyDb).setStateValue('legacy_migrated', '1');
  } finally {
    legacyDb.close();
  }
}

function createWindow(): BrowserWindow {
  Menu.setApplicationMenu(null);

  const win = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#0C0E14',
    title: 'STUDYFORGE — AI Personal Study Companion',
    icon: resolveIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Open OAuth / external links cleanly in default browser when requested
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl && !app.isPackaged) {
    win.loadURL(devUrl);
  } else {
    const indexHtml = path.join(__dirname, '..', '..', 'dist', 'index.html');
    win.loadFile(indexHtml);
  }

  win.on('closed', () => {
    mainWindow = null;
  });

  return win;
}

app.setAppUserModelId('com.studyforge.desktop');

// Register custom protocol for desktop OAuth & email verification deep links
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('studyforge', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('studyforge');
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const deepUrl = extractDeepLinkArg(argv);
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    if (deepUrl) {
      deliverDeepLink(deepUrl);
    }
  });

  app.on('open-url', (event, url) => {
    event.preventDefault();
    if (url.toLowerCase().startsWith('studyforge://')) {
      deliverDeepLink(url);
    }
  });

  app.whenReady().then(() => {
    dataDir = process.env.STUDYFORGE_DATA_DIR?.trim() || app.getPath('userData');
    activeWorkspace = createWorkspace(null);

    registerIpcHandlers({
      getWorkspace: () => {
        if (!activeWorkspace) {
          activeWorkspace = createWorkspace(null);
        }
        return activeWorkspace;
      },
      getWindow: () => mainWindow,
      switchUserWorkspace,
      inspectLegacyData,
      migrateLegacyDataToCurrentUser,
      dismissLegacyMigrationPrompt,
    });

    mainWindow = createWindow();
    const initialDeepUrl = extractDeepLinkArg(process.argv);
    if (initialDeepUrl) {
      pendingDeepLink = initialDeepUrl;
    }
    mainWindow.webContents.on('did-finish-load', () => {
      if (pendingDeepLink && mainWindow && !mainWindow.isDestroyed()) {
        const queued = pendingDeepLink;
        pendingDeepLink = null;
        mainWindow.webContents.send('auth:deepLink', queued);
      }
    });

    setTimeout(() => {
      if (activeWorkspace?.userId) {
        activeWorkspace.notifications.checkAndNotifyDueItems();
      }
    }, 2500);

    reminderInterval = setInterval(() => {
      if (activeWorkspace?.userId) {
        activeWorkspace.notifications.checkAndNotifyDueItems();
      }
    }, 30 * 60 * 1000);

    timerInterval = setInterval(() => {
      if (!activeWorkspace) return;
      const { state, justExpired } = activeWorkspace.timerService.tick(1);
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (state.status === 'running' || justExpired) {
          mainWindow.webContents.send('timer:update', state);
        }
        if (justExpired) {
          mainWindow.webContents.send('timer:expired', state);
          const label =
            state.mode === 'pomodoro'
              ? `${state.pomodoroPhase.replace('_', ' ')} finished (${state.topicTitle})`
              : `Study timer finished for "${state.topicTitle}"`;
          activeWorkspace.notifications.sendDesktopNotification('STUDYFORGE — Timer Complete', label);
        }
      }
    }, 1000);

    app.on('before-quit', () => {
      if (activeWorkspace) {
        const current = activeWorkspace.timerService.getState();
        if (current.status === 'running') {
          activeWorkspace.timerService.pauseTimer();
        }
        activeWorkspace.db.close();
      }
      if (timerInterval) clearInterval(timerInterval);
      if (reminderInterval) clearInterval(reminderInterval);
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
