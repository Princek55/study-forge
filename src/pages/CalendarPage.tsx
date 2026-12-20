import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  GraduationCap,
  Link2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ExamItem } from '@shared/types';
import { addDaysLocal, getWeekBoundsLocal, toLocalDateString } from '@shared/dateUtils';
import { Card } from '@/components/common/CommonUi';
import { isValidSafeUrl, openSafeExternalUrl } from '@/config/neuralConfig';
import { useAppStore } from '@/stores/useAppStore';
import {
  useUiPreferences,
  type CalendarCategory,
  type CalendarEvent,
} from '@/stores/useUiPreferences';

type CalendarView = 'month' | 'week' | 'day';

const CATEGORIES: CalendarCategory[] = [
  'Study',
  'Meeting',
  'Exam',
  'Revision',
  'Personal',
  'Deadline',
];

const CATEGORY_COLORS: Record<CalendarCategory, string> = {
  Study: '#7657D9',
  Meeting: '#7397E8',
  Exam: '#F43F5E',
  Revision: '#10B981',
  Personal: '#F59E0B',
  Deadline: '#EC4899',
};

const REMINDER_OPTIONS = [
  { value: 0, label: 'No reminder' },
  { value: 5, label: '5 minutes before' },
  { value: 10, label: '10 minutes before' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
];

function buildMonthCells(year: number, monthIdx: number) {
  const first = new Date(year, monthIdx, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const prevDays = new Date(year, monthIdx, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, '0');

  const out: Array<{ dateStr: string; day: number; inMonth: boolean }> = [];
  for (let i = startDay - 1; i >= 0; i -= 1) {
    const d = prevDays - i;
    const dt = new Date(year, monthIdx - 1, d);
    out.push({
      dateStr: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(d)}`,
      day: d,
      inMonth: false,
    });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    out.push({ dateStr: `${year}-${pad(monthIdx + 1)}-${pad(d)}`, day: d, inMonth: true });
  }
  while (out.length < 42) {
    const d = out.length - (startDay + daysInMonth) + 1;
    const dt = new Date(year, monthIdx + 1, d);
    out.push({
      dateStr: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(d)}`,
      day: d,
      inMonth: false,
    });
  }
  return out;
}

export function CalendarPage() {
  const { dataVersion, pushToast } = useAppStore();
  const {
    calendarEvents,
    calendarNotificationsEnabled,
    setCalendarNotificationsEnabled,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
  } = useUiPreferences();

  const todayStr = toLocalDateString();
  const [view, setView] = useState<CalendarView>('month');
  const [anchorDate, setAnchorDate] = useState(todayStr);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:00');
  const [category, setCategory] = useState<CalendarCategory>('Study');
  const [reminderMinutes, setReminderMinutes] = useState(15);
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  useEffect(() => {
    void window.studyforge.listExams().then(setExams);
  }, [dataVersion]);

  const anchorParts = anchorDate.split('-').map(Number);
  const anchorYear = anchorParts[0] || new Date().getFullYear();
  const anchorMonthIdx = (anchorParts[1] || 1) - 1;

  const monthCells = useMemo(
    () => buildMonthCells(anchorYear, anchorMonthIdx),
    [anchorYear, anchorMonthIdx]
  );

  const weekBounds = useMemo(() => getWeekBoundsLocal(anchorDate), [anchorDate]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of calendarEvents) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [calendarEvents]);

  const examsByDate = useMemo(() => {
    const map = new Map<string, ExamItem[]>();
    for (const ex of exams) {
      const list = map.get(ex.examDate) ?? [];
      list.push(ex);
      map.set(ex.examDate, list);
    }
    return map;
  }, [exams]);

  const upcomingEvents = useMemo(() => {
    return calendarEvents
      .filter((e) => e.date >= todayStr)
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))
      .slice(0, 8);
  }, [calendarEvents, todayStr]);

  const openCreateModal = (prefillDate?: string) => {
    setEditingEvent(null);
    setTitle('');
    setDescription('');
    setDate(prefillDate ?? selectedDate);
    setStartTime('16:00');
    setEndTime('17:00');
    setCategory('Study');
    setReminderMinutes(15);
    setUrl('');
    setUrlError(null);
    setModalOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setTitle(ev.title);
    setDescription(ev.description);
    setDate(ev.date);
    setStartTime(ev.startTime);
    setEndTime(ev.endTime);
    setCategory(ev.category);
    setReminderMinutes(ev.reminderMinutes);
    setUrl(ev.url ?? '');
    setUrlError(null);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;

    const cleanUrl = url.trim();
    if (cleanUrl && !isValidSafeUrl(cleanUrl)) {
      setUrlError('Please enter a valid http:// or https:// URL.');
      return;
    }
    setUrlError(null);

    if (editingEvent) {
      updateCalendarEvent(editingEvent.id, {
        title: title.trim(),
        description: description.trim(),
        date,
        startTime,
        endTime,
        category,
        reminderMinutes,
        url: cleanUrl || undefined,
      });
      pushToast('success', 'Event updated.');
    } else {
      addCalendarEvent({
        title: title.trim(),
        description: description.trim(),
        date,
        startTime,
        endTime,
        category,
        reminderMinutes,
        url: cleanUrl || undefined,
      });
      pushToast('success', `Scheduled "${title.trim()}".`);
    }
    setSelectedDate(date);
    setModalOpen(false);
  };

  const handleDelete = (ev: CalendarEvent) => {
    deleteCalendarEvent(ev.id);
    pushToast('info', `Deleted "${ev.title}".`);
  };

  const handleNavigate = (dir: -1 | 1) => {
    if (view === 'month') {
      const d = new Date(anchorYear, anchorMonthIdx + dir, 1);
      const pad = (n: number) => String(n).padStart(2, '0');
      setAnchorDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`);
    } else if (view === 'week') {
      setAnchorDate(addDaysLocal(anchorDate, dir * 7));
    } else {
      const next = addDaysLocal(anchorDate, dir);
      setAnchorDate(next);
      setSelectedDate(next);
    }
  };

  const handleRequestNotifPermission = async () => {
    if (!('Notification' in window)) {
      pushToast('info', 'Browser notifications are not supported here; in-app alerts stay active.');
      return;
    }
    const res = await Notification.requestPermission();
    setNotifPermission(res);
    setCalendarNotificationsEnabled(true);
    pushToast(
      res === 'granted' ? 'success' : 'info',
      res === 'granted'
        ? 'Browser event reminders enabled.'
        : 'Permission declined — in-app toast reminders will still fire.'
    );
  };

  const headerTitle =
    view === 'month'
      ? new Date(anchorYear, anchorMonthIdx, 1).toLocaleDateString(undefined, {
          month: 'long',
          year: 'numeric',
        })
      : view === 'week'
      ? `${weekBounds.weekStart} → ${weekBounds.weekEnd}`
      : new Date(`${anchorDate}T00:00:00`).toLocaleDateString(undefined, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        });

  const selectedDayEvents = eventsByDate.get(selectedDate) ?? [];
  const selectedDayExams = examsByDate.get(selectedDate) ?? [];

  return (
    <div className="animate-neural-fade-up space-y-5 pb-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Interactive Calendar</h1>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Schedule study sessions, meetings, links &amp; reminders · Synced with your Exam Planner
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              notifPermission === 'granted'
                ? setCalendarNotificationsEnabled(!calendarNotificationsEnabled)
                : void handleRequestNotifPermission()
            }
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              calendarNotificationsEnabled
                ? 'border-[#7397E8]/40 bg-[#7397E8]/15 text-[#7397E8]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)]'
            }`}
          >
            {calendarNotificationsEnabled ? (
              <Bell className="h-3.5 w-3.5" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            {notifPermission === 'granted'
              ? calendarNotificationsEnabled
                ? 'Reminders On'
                : 'Reminders Off'
              : 'Enable Alerts'}
          </button>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" /> Add Event
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <Card className="flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleNavigate(-1)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:border-[#7657D9]/50"
            aria-label="Previous"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setAnchorDate(todayStr);
              setSelectedDate(todayStr);
            }}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[#7397E8] hover:border-[#7397E8]/50"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => handleNavigate(1)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:border-[#7657D9]/50"
            aria-label="Next"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="ml-2 text-sm font-semibold text-[var(--text-primary)]">
            {headerTitle}
          </span>
        </div>

        <div className="flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
          {(['month', 'week', 'day'] as CalendarView[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`rounded-full px-3.5 py-1 font-medium capitalize transition ${
                view === v
                  ? 'bg-[#7657D9] text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </Card>

      {/* Main Layout: Calendar Grid + Selected/Upcoming Sidebar */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="p-4 xl:col-span-8">
          {view === 'month' && (
            <>
              <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-medium text-[var(--text-muted)]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {monthCells.map((cell) => {
                  const isToday = cell.dateStr === todayStr;
                  const isSelected = cell.dateStr === selectedDate;
                  const dayEvents = eventsByDate.get(cell.dateStr) ?? [];
                  const dayExams = examsByDate.get(cell.dateStr) ?? [];
                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() => setSelectedDate(cell.dateStr)}
                      className={`flex min-h-[78px] flex-col rounded-xl border p-1.5 text-left transition sm:min-h-[90px] ${
                        isSelected
                          ? 'border-[#7657D9] bg-[#7657D9]/12'
                          : isToday
                          ? 'border-[#7397E8]/55 bg-[#7397E8]/10'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-[var(--border-strong)]'
                      } ${!cell.inMonth ? 'opacity-45' : ''}`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                            isToday
                              ? 'bg-[#7657D9] text-white'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {cell.day}
                        </span>
                      </div>
                      <div className="mt-1 space-y-0.5 overflow-hidden">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className="truncate rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
                            style={{ backgroundColor: CATEGORY_COLORS[ev.category] }}
                          >
                            {ev.title}
                          </div>
                        ))}
                        {dayExams.slice(0, 1).map((ex) => (
                          <div
                            key={`ex-${ex.id}`}
                            className="truncate rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-medium text-rose-400"
                          >
                            Exam: {ex.examName}
                          </div>
                        ))}
                        {dayEvents.length + dayExams.length > 2 && (
                          <div className="px-1 text-[9.5px] text-[var(--text-muted)]">
                            +{dayEvents.length + dayExams.length - 2} more
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {view === 'week' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-7">
              {weekBounds.days.map((dayStr) => {
                const isToday = dayStr === todayStr;
                const dObj = new Date(`${dayStr}T00:00:00`);
                const label = dObj.toLocaleDateString(undefined, { weekday: 'short' });
                const dayNum = dObj.getDate();
                const dayEvents = eventsByDate.get(dayStr) ?? [];
                const dayExams = examsByDate.get(dayStr) ?? [];
                return (
                  <div
                    key={dayStr}
                    className={`flex min-h-[240px] flex-col rounded-xl border p-2.5 ${
                      isToday
                        ? 'border-[#7657D9]/60 bg-[#7657D9]/10'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDate(dayStr)}
                      className="mb-2 flex items-center justify-between text-left"
                    >
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {label}
                      </span>
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                          isToday ? 'bg-[#7657D9] text-white' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {dayNum}
                      </span>
                    </button>
                    <div className="flex-1 space-y-1.5">
                      {dayEvents.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => openEditModal(ev)}
                          className="w-full rounded-lg p-1.5 text-left text-[10.5px] text-white transition hover:brightness-110"
                          style={{ backgroundColor: CATEGORY_COLORS[ev.category] }}
                        >
                          <div className="truncate font-semibold">{ev.title}</div>
                          <div className="opacity-85 tabular-nums">{ev.startTime}</div>
                        </button>
                      ))}
                      {dayExams.map((ex) => (
                        <div
                          key={`wx-${ex.id}`}
                          className="rounded-lg border border-rose-500/35 bg-rose-500/15 p-1.5 text-[10.5px] text-rose-400"
                        >
                          <div className="truncate font-semibold">{ex.examName}</div>
                          <div className="opacity-80">{ex.subjectName}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {view === 'day' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  Schedule for {anchorDate}
                </span>
                <button
                  type="button"
                  onClick={() => openCreateModal(anchorDate)}
                  className="text-xs font-medium text-[#7397E8] hover:underline"
                >
                  + Add Event on this day
                </button>
              </div>
              {(eventsByDate.get(anchorDate) ?? []).length === 0 &&
              (examsByDate.get(anchorDate) ?? []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] py-12 text-center text-xs text-[var(--text-muted)]">
                  No events or exams scheduled for this day.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(eventsByDate.get(anchorDate) ?? []).map((ev) => (
                    <EventRowCard
                      key={ev.id}
                      ev={ev}
                      onEdit={openEditModal}
                      onDelete={handleDelete}
                    />
                  ))}
                  {(examsByDate.get(anchorDate) ?? []).map((ex) => (
                    <div
                      key={`dx-${ex.id}`}
                      className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <GraduationCap className="h-4 w-4 text-rose-400" />
                        <div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {ex.examName}
                          </div>
                          <div className="text-[var(--text-muted)]">
                            {ex.subjectName} · Readiness {ex.readinessPercent}%
                          </div>
                        </div>
                      </div>
                      <span className="font-semibold text-rose-400">Exam</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="mt-4 text-[10.5px] text-[var(--text-faint)]">
            Custom calendar events are stored locally in this browser (no database schema changes). Exams are read directly from your backend Exam Planner.
          </p>
        </Card>

        {/* Right Side Panel: Selected Day + Upcoming Events */}
        <div className="space-y-4 xl:col-span-4">
          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {selectedDate === todayStr ? 'Today' : selectedDate}
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {selectedDayEvents.length + selectedDayExams.length} scheduled item(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCreateModal(selectedDate)}
                className="rounded-lg bg-[#7657D9]/18 p-2 text-[#8E72F5] hover:bg-[#7657D9]/28"
                title="Add event on selected date"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {selectedDayEvents.length === 0 && selectedDayExams.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                Nothing scheduled for {selectedDate}.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedDayEvents.map((ev) => (
                  <EventRowCard
                    key={ev.id}
                    ev={ev}
                    onEdit={openEditModal}
                    onDelete={handleDelete}
                  />
                ))}
                {selectedDayExams.map((ex) => (
                  <div
                    key={`se-${ex.id}`}
                    className="flex items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs"
                  >
                    <GraduationCap className="h-4 w-4 shrink-0 text-rose-400" />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--text-primary)]">
                        {ex.examName}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">{ex.subjectName}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3 p-4">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-[#7397E8]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Upcoming Events</h2>
            </div>

            {upcomingEvents.length === 0 ? (
              <p className="py-3 text-center text-xs text-[var(--text-muted)]">
                No upcoming custom events yet.
              </p>
            ) : (
              <div className="space-y-2">
                {upcomingEvents.map((ev) => (
                  <EventRowCard
                    key={ev.id}
                    ev={ev}
                    onEdit={openEditModal}
                    onDelete={handleDelete}
                    showDate
                  />
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Add / Edit Event Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="neural-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {editingEvent ? 'Edit Event' : 'Add Calendar Event'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Event Title *
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Team Meeting"
                  className="neural-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional notes or agenda..."
                  className="neural-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="neural-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="neural-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="neural-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CalendarCategory)}
                    className="neural-input w-full rounded-xl px-3 py-2 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Reminder
                  </label>
                  <select
                    value={reminderMinutes}
                    onChange={(e) => setReminderMinutes(Number(e.target.value))}
                    className="neural-input w-full rounded-xl px-3 py-2 text-xs"
                  >
                    {REMINDER_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Meeting / Activity URL (optional)
                </label>
                <div className="relative">
                  <Link2 className="absolute top-2.5 left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <input
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value);
                      setUrlError(null);
                    }}
                    placeholder="https://example.com/meeting"
                    className="neural-input w-full rounded-xl py-2 pr-3 pl-9 text-xs"
                  />
                </div>
                {urlError && <p className="mt-1 text-[11px] text-rose-400">{urlError}</p>}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-5 py-2 text-xs font-semibold text-white hover:brightness-110"
                >
                  {editingEvent ? 'Save Changes' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function EventRowCard({
  ev,
  onEdit,
  onDelete,
  showDate = false,
}: {
  ev: CalendarEvent;
  onEdit: (ev: CalendarEvent) => void;
  onDelete: (ev: CalendarEvent) => void;
  showDate?: boolean;
}) {
  const hasValidUrl = Boolean(ev.url && isValidSafeUrl(ev.url));
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 transition hover:border-[#7657D9]/40">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: CATEGORY_COLORS[ev.category] }}
          />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
              {ev.title}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[var(--text-muted)] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {showDate ? `${ev.date} · ` : ''}
                {ev.startTime}–{ev.endTime}
              </span>
              <span
                className="rounded px-1.5 py-0.2 font-medium text-white"
                style={{ backgroundColor: `${CATEGORY_COLORS[ev.category]}CC` }}
              >
                {ev.category}
              </span>
            </div>
            {ev.description && (
              <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                {ev.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(ev)}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            title="Edit event"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(ev)}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
            title="Delete event"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {hasValidUrl && ev.url && (
        <div className="mt-2.5 flex justify-end">
          <button
            type="button"
            onClick={() => openSafeExternalUrl(ev.url!)}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-3 py-1 text-[11px] font-semibold text-white transition hover:brightness-110"
          >
            <ExternalLink className="h-3 w-3" /> Join / Open
          </button>
        </div>
      )}
    </div>
  );
}
