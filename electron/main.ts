import path from 'node:path';
import { app, BrowserWindow, Menu } from 'electron';
import { openDatabase } from './db/connection';
import { runMigrations } from './db/migrator';
import { SettingsRepository } from './db/repositories/settingsRepo';
import { StudyRepository } from './db/repositories/studyRepo';
import { registerIpcHandlers } from './ipc/registerHandlers';
import { AiService } from './services/aiService';
import { AnalyticsService } from './services/analyticsService';
import { CsvExportService } from './services/csvExportService';
import { NotificationService } from './services/notificationService';
import { RecoveryAndExamPlanner } from './services/recoveryPlanner';
import { SecureKeyVault } from './services/secureStorage';
import { SpacedRepetitionService } from './services/spacedRepetition';
import { TimerService } from './services/timerService';

let mainWindow: BrowserWindow | null = null;
let timerInterval: NodeJS.Timeout | null = null;
let reminderInterval: NodeJS.Timeout | null = null;

function resolveIconPath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'build', 'icon.png'),
    path.join(__dirname, '..', '..', 'build', 'icon.png'),
    path.join(process.resourcesPath ?? '', 'icon.png'),
  ];
  return candidates[0];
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

app.whenReady().then(() => {
  const dataDir = process.env.STUDYFORGE_DATA_DIR?.trim() || app.getPath('userData');
  const dbPath = path.join(dataDir, 'studyforge.db');
  const db = openDatabase(dbPath);
  runMigrations(db);

  const settingsRepo = new SettingsRepository(db);
  const studyRepo = new StudyRepository(db);
  const srs = new SpacedRepetitionService(db);
  const timerService = new TimerService(db, studyRepo, settingsRepo, srs);
  const recoveryPlanner = new RecoveryAndExamPlanner(studyRepo);
  const analytics = new AnalyticsService(db, studyRepo, settingsRepo, srs);
  const csvExport = new CsvExportService(db, studyRepo, srs);
  const vault = new SecureKeyVault(dataDir);
  const aiService = new AiService(db, vault, settingsRepo, studyRepo, srs, analytics);
  const notifications = new NotificationService(settingsRepo, srs, studyRepo);

  // Restore persisted timer cleanly on startup
  timerService.restoreOnStartup();

  registerIpcHandlers({
    studyRepo,
    settingsRepo,
    srs,
    timerService,
    recoveryPlanner,
    analytics,
    csvExport,
    vault,
    aiService,
    getWindow: () => mainWindow,
  });

  mainWindow = createWindow();

  // Check overdue/due revisions and upcoming exams after startup
  setTimeout(() => {
    notifications.checkAndNotifyDueItems();
  }, 2500);

  reminderInterval = setInterval(() => {
    notifications.checkAndNotifyDueItems();
  }, 30 * 60 * 1000);

  // 1-second timer loop persisted in SQLite
  timerInterval = setInterval(() => {
    const { state, justExpired } = timerService.tick(1);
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
        notifications.sendDesktopNotification('STUDYFORGE — Timer Complete', label);
      }
    }
  }, 1000);

  app.on('before-quit', () => {
    const current = timerService.getState();
    if (current.status === 'running') {
      timerService.pauseTimer();
    }
    if (timerInterval) clearInterval(timerInterval);
    if (reminderInterval) clearInterval(reminderInterval);
    db.close();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
