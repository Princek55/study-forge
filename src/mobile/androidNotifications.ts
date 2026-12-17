import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { toLocalDateString } from '@shared/dateUtils';
import type { SettingsRepository } from '../../electron/db/repositories/settingsRepo';
import type { StudyRepository } from '../../electron/db/repositories/studyRepo';
import type { SpacedRepetitionService } from '../../electron/services/spacedRepetition';

const TIMER_NOTIFICATION_ID = 9001;
let dynamicNotifId = 1000;

export class AndroidNotificationService {
  private permissionChecked = false;

  constructor(
    private readonly settingsRepo: SettingsRepository,
    private readonly srs: SpacedRepetitionService,
    private readonly studyRepo: StudyRepository
  ) {}

  private async ensurePermission(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      if (typeof Notification === 'undefined') return false;
      if (Notification.permission === 'granted') return true;
      if (Notification.permission !== 'denied') {
        const res = await Notification.requestPermission();
        return res === 'granted';
      }
      return false;
    }

    try {
      const check = await LocalNotifications.checkPermissions();
      if (check.display === 'granted') return true;
      if (!this.permissionChecked) {
        this.permissionChecked = true;
        const req = await LocalNotifications.requestPermissions();
        return req.display === 'granted';
      }
      return false;
    } catch {
      return false;
    }
  }

  async sendNotification(title: string, body: string): Promise<void> {
    const settings = this.settingsRepo.getAll();
    if (!settings.desktopNotifications) return;

    const ok = await this.ensurePermission();
    if (!ok) return;

    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: dynamicNotifId++,
            title,
            body,
            schedule: { at: new Date(Date.now() + 250) },
          },
        ],
      });
    } else if (typeof Notification !== 'undefined') {
      new Notification(title, { body });
    }
  }

  async scheduleTimerCompletion(remainingSeconds: number, body: string): Promise<void> {
    if (!Capacitor.isNativePlatform() || remainingSeconds <= 0) return;
    const settings = this.settingsRepo.getAll();
    if (!settings.desktopNotifications) return;
    const ok = await this.ensurePermission();
    if (!ok) return;

    try {
      await LocalNotifications.cancel({ notifications: [{ id: TIMER_NOTIFICATION_ID }] });
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TIMER_NOTIFICATION_ID,
            title: 'STUDYFORGE — Timer Complete',
            body,
            schedule: { at: new Date(Date.now() + remainingSeconds * 1000), allowWhileIdle: true },
          },
        ],
      });
    } catch {
      // ignore scheduling failures on restricted devices
    }
  }

  async cancelTimerCompletion(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await LocalNotifications.cancel({ notifications: [{ id: TIMER_NOTIFICATION_ID }] });
    } catch {
      // ignore
    }
  }

  async checkAndNotifyDueItems(): Promise<void> {
    const settings = this.settingsRepo.getAll();
    if (!settings.desktopNotifications || !settings.revisionReminderEnabled) return;

    const today = toLocalDateString();
    const overdueCount = this.srs.getOverdueCount(today);
    const dueTodayCount = this.srs.getDueTodayCount(today);

    if (overdueCount > 0 || dueTodayCount > 0) {
      const key = `revision-digest-${today}-${overdueCount}-${dueTodayCount}`;
      if (!this.settingsRepo.hasNotificationBeenSent(key)) {
        const parts: string[] = [];
        if (overdueCount > 0) parts.push(`${overdueCount} overdue revision(s)`);
        if (dueTodayCount > 0) parts.push(`${dueTodayCount} revision(s) due today`);
        await this.sendNotification(
          'STUDYFORGE — Revision Reminder',
          `You have ${parts.join(' and ')} waiting in Revision Center.`
        );
        this.settingsRepo.markNotificationSent(key);
      }
    }

    const upcomingExams = this.studyRepo
      .listExams(today)
      .filter((e) => e.daysRemaining >= 0 && e.daysRemaining <= 3);
    for (const exam of upcomingExams) {
      const key = `exam-alert-${exam.id}-${today}`;
      if (!this.settingsRepo.hasNotificationBeenSent(key)) {
        await this.sendNotification(
          `STUDYFORGE — Exam in ${exam.daysRemaining}d`,
          `${exam.examName} (${exam.subjectName}) is on ${exam.examDate}. Readiness: ${exam.readinessPercent}%.`
        );
        this.settingsRepo.markNotificationSent(key);
      }
    }
  }
}
