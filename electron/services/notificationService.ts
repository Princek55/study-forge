import { Notification } from 'electron';
import { toLocalDateString } from '../../shared/dateUtils';
import { SettingsRepository } from '../db/repositories/settingsRepo';
import { StudyRepository } from '../db/repositories/studyRepo';
import { SpacedRepetitionService } from './spacedRepetition';

export class NotificationService {
  constructor(
    private readonly settingsRepo: SettingsRepository,
    private readonly srs: SpacedRepetitionService,
    private readonly studyRepo: StudyRepository
  ) {}

  sendDesktopNotification(title: string, body: string): void {
    const settings = this.settingsRepo.getAll();
    if (!settings.desktopNotifications) return;
    if (!Notification.isSupported()) return;

    const notif = new Notification({ title, body, silent: false });
    notif.show();
  }

  /**
   * Checks due/overdue revisions and imminent exams, firing at most one digest notification per day.
   */
  checkAndNotifyDueItems(): void {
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
        this.sendDesktopNotification(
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
        this.sendDesktopNotification(
          `STUDYFORGE — Exam in ${exam.daysRemaining}d`,
          `${exam.examName} (${exam.subjectName}) is on ${exam.examDate}. Readiness: ${exam.readinessPercent}%.`
        );
        this.settingsRepo.markNotificationSent(key);
      }
    }
  }
}
