/**
 * Local calendar date utilities (YYYY-MM-DD) free from UTC midnight drift.
 */

export function toLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

export function addDaysLocal(dateStr: string, days: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return toLocalDateString(dt);
}

export function diffDaysLocal(fromDateStr: string, toDateStr: string): number {
  const from = parseLocalDate(fromDateStr);
  const to = parseLocalDate(toDateStr);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function getWeekBoundsLocal(referenceDateStr: string = toLocalDateString()): {
  weekStart: string;
  weekEnd: string;
  days: string[];
} {
  const ref = parseLocalDate(referenceDateStr);
  // Monday as start of study week (Mon=1..Sun=0->7)
  const jsDay = ref.getDay();
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(ref);
  monday.setDate(ref.getDate() + offsetToMonday);
  const weekStart = toLocalDateString(monday);
  const days = Array.from({ length: 7 }, (_, i) => addDaysLocal(weekStart, i));
  return {
    weekStart,
    weekEnd: days[6],
    days,
  };
}

export function formatMinutesReadable(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
