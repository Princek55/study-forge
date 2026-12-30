import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'dark' | 'light' | 'system';
export type MemojiGender = 'male' | 'female';
export type MemojiExpression =
  | 'neutral'
  | 'happy'
  | 'thinking'
  | 'listening'
  | 'speaking'
  | 'surprised'
  | 'encouraging';

export type AiOrbState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'thinking'
  | 'responding'
  | 'speaking'
  | 'error';

export type CalendarCategory =
  | 'Study'
  | 'Meeting'
  | 'Exam'
  | 'Revision'
  | 'Personal'
  | 'Deadline';

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  category: CalendarCategory;
  reminderMinutes: number; // 0 = none, 5, 10, 15, 30, 60
  url?: string;
  createdAt: string;
  notified?: boolean;
}

export interface LocalUserNote {
  id: string;
  title: string;
  content: string;
  folder: string;
  tags: string[];
  updatedAt: string;
  createdAt: string;
}

interface UiPreferencesState {
  themeMode: ThemeMode;
  resolvedTheme: 'dark' | 'light';
  memojiGender: MemojiGender;
  memojiSpeechEnabled: boolean;
  voiceAutoSpeak: boolean;
  preferredMaleVoiceUri: string | null;
  preferredFemaleVoiceUri: string | null;
  voiceRate: number;
  calendarNotificationsEnabled: boolean;
  firedReminderIds: string[];
  calendarEvents: CalendarEvent[];
  localNotes: LocalUserNote[];
  // Transient live companion state (not persisted)
  memojiExpression: MemojiExpression;
  memojiBubble: string | null;
  aiOrbState: AiOrbState;

  setThemeMode: (mode: ThemeMode) => void;
  setResolvedTheme: (theme: 'dark' | 'light') => void;
  setMemojiGender: (gender: MemojiGender) => void;
  setMemojiSpeechEnabled: (enabled: boolean) => void;
  setVoiceAutoSpeak: (enabled: boolean) => void;
  setPreferredMaleVoiceUri: (uri: string | null) => void;
  setPreferredFemaleVoiceUri: (uri: string | null) => void;
  setVoiceRate: (rate: number) => void;
  setCalendarNotificationsEnabled: (enabled: boolean) => void;
  setMemojiState: (expression: MemojiExpression, bubble?: string | null) => void;
  setAiOrbState: (state: AiOrbState) => void;

  addCalendarEvent: (ev: Omit<CalendarEvent, 'id' | 'createdAt'>) => CalendarEvent;
  updateCalendarEvent: (id: string, patch: Partial<Omit<CalendarEvent, 'id' | 'createdAt'>>) => void;
  deleteCalendarEvent: (id: string) => void;
  markReminderFired: (eventId: string) => void;

  addLocalNote: (note: Omit<LocalUserNote, 'id' | 'createdAt' | 'updatedAt'>) => LocalUserNote;
  updateLocalNote: (id: string, patch: Partial<Omit<LocalUserNote, 'id' | 'createdAt'>>) => void;
  deleteLocalNote: (id: string) => void;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function resolveEffectiveTheme(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyThemeToDocument(theme: 'dark' | 'light'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
  root.setAttribute('data-theme', theme);
}

export const useUiPreferences = create<UiPreferencesState>()(
  persist(
    (set) => ({
      themeMode: 'light',
      resolvedTheme: 'light',
      memojiGender: 'female',
      memojiSpeechEnabled: true,
      voiceAutoSpeak: false,
      preferredMaleVoiceUri: null,
      preferredFemaleVoiceUri: null,
      voiceRate: 0.98,
      calendarNotificationsEnabled: true,
      firedReminderIds: [],
      calendarEvents: [],
      localNotes: [],
      memojiExpression: 'happy',
      memojiBubble: null,
      aiOrbState: 'idle',

      setThemeMode: (themeMode) => {
        const resolved = resolveEffectiveTheme(themeMode);
        applyThemeToDocument(resolved);
        set({ themeMode, resolvedTheme: resolved });
      },
      setResolvedTheme: (resolvedTheme) => {
        applyThemeToDocument(resolvedTheme);
        set({ resolvedTheme });
      },
      setMemojiGender: (memojiGender) => set({ memojiGender }),
      setMemojiSpeechEnabled: (memojiSpeechEnabled) => set({ memojiSpeechEnabled }),
      setVoiceAutoSpeak: (voiceAutoSpeak) => set({ voiceAutoSpeak }),
      setPreferredMaleVoiceUri: (preferredMaleVoiceUri) => set({ preferredMaleVoiceUri }),
      setPreferredFemaleVoiceUri: (preferredFemaleVoiceUri) => set({ preferredFemaleVoiceUri }),
      setVoiceRate: (voiceRate) => set({ voiceRate: Math.max(0.75, Math.min(1.25, voiceRate)) }),
      setCalendarNotificationsEnabled: (calendarNotificationsEnabled) =>
        set({ calendarNotificationsEnabled }),
      setMemojiState: (memojiExpression, memojiBubble) =>
        set((s) => ({
          memojiExpression,
          memojiBubble: memojiBubble !== undefined ? memojiBubble : s.memojiBubble,
        })),
      setAiOrbState: (aiOrbState) => set({ aiOrbState }),

      addCalendarEvent: (ev) => {
        const created: CalendarEvent = {
          ...ev,
          id: makeId('ev'),
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ calendarEvents: [...s.calendarEvents, created] }));
        return created;
      },
      updateCalendarEvent: (id, patch) =>
        set((s) => ({
          calendarEvents: s.calendarEvents.map((e) => (e.id === id ? { ...e, ...patch } : e)),
          firedReminderIds:
            patch.date !== undefined || patch.startTime !== undefined || patch.reminderMinutes !== undefined
              ? s.firedReminderIds.filter((r) => r !== id)
              : s.firedReminderIds,
        })),
      deleteCalendarEvent: (id) =>
        set((s) => ({
          calendarEvents: s.calendarEvents.filter((e) => e.id !== id),
          firedReminderIds: s.firedReminderIds.filter((r) => r !== id),
        })),
      markReminderFired: (eventId) =>
        set((s) =>
          s.firedReminderIds.includes(eventId)
            ? s
            : { firedReminderIds: [...s.firedReminderIds.slice(-100), eventId] }
        ),

      addLocalNote: (note) => {
        const now = new Date().toISOString();
        const created: LocalUserNote = {
          ...note,
          id: makeId('note'),
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ localNotes: [created, ...s.localNotes] }));
        return created;
      },
      updateLocalNote: (id, patch) =>
        set((s) => ({
          localNotes: s.localNotes.map((n) =>
            n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
          ),
        })),
      deleteLocalNote: (id) =>
        set((s) => ({ localNotes: s.localNotes.filter((n) => n.id !== id) })),
    }),
    {
      name: 'neural_ui_preferences_v1',
      partialize: (state) => ({
        themeMode: state.themeMode,
        memojiGender: state.memojiGender,
        memojiSpeechEnabled: state.memojiSpeechEnabled,
        voiceAutoSpeak: state.voiceAutoSpeak,
        preferredMaleVoiceUri: state.preferredMaleVoiceUri,
        preferredFemaleVoiceUri: state.preferredFemaleVoiceUri,
        voiceRate: state.voiceRate,
        calendarNotificationsEnabled: state.calendarNotificationsEnabled,
        firedReminderIds: state.firedReminderIds,
        calendarEvents: state.calendarEvents,
        localNotes: state.localNotes,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          const resolved = resolveEffectiveTheme(state.themeMode);
          applyThemeToDocument(resolved);
          state.setResolvedTheme(resolved);
        }
      },
    }
  )
);
