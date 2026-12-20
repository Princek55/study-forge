import { useEffect } from 'react';
import { useAppStore } from '@/stores/useAppStore';
import { useUiPreferences } from '@/stores/useUiPreferences';

function parseEventStartMs(dateStr: string, timeStr: string): number | null {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '09:00').split(':').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0).getTime();
}

export function useCalendarReminders() {
  const calendarEvents = useUiPreferences((s) => s.calendarEvents);
  const enabled = useUiPreferences((s) => s.calendarNotificationsEnabled);
  const firedReminderIds = useUiPreferences((s) => s.firedReminderIds);
  const markReminderFired = useUiPreferences((s) => s.markReminderFired);
  const pushToast = useAppStore((s) => s.pushToast);

  useEffect(() => {
    if (!enabled) return;

    const check = () => {
      const now = Date.now();
      for (const ev of calendarEvents) {
        if (!ev.reminderMinutes || ev.reminderMinutes <= 0) continue;
        if (firedReminderIds.includes(ev.id)) continue;

        const startMs = parseEventStartMs(ev.date, ev.startTime);
        if (!startMs) continue;

        const triggerMs = startMs - ev.reminderMinutes * 60 * 1000;
        // Fire if inside [triggerMs, startMs + 5m]
        if (now >= triggerMs && now <= startMs + 5 * 60 * 1000) {
          markReminderFired(ev.id);
          const minsAway = Math.max(0, Math.round((startMs - now) / 60000));
          const label =
            minsAway === 0
              ? `"${ev.title}" is starting now.`
              : `"${ev.title}" starts in ${minsAway} min (${ev.startTime}).`;

          pushToast('info', `Reminder: ${label}`);

          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification('STUDYFORGE Calendar Reminder', {
                body: label,
                tag: `neural-ev-${ev.id}`,
              });
            } catch {
              // Ignore browser notification errors
            }
          }
        }
      }
    };

    check();
    const id = window.setInterval(check, 25000);
    return () => window.clearInterval(id);
  }, [calendarEvents, enabled, firedReminderIds, markReminderFired, pushToast]);
}
