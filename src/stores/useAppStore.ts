import { create } from 'zustand';
import type { ActiveTimerState, AppSettings, NavSection } from '@shared/types';

export interface ToastItem {
  id: number;
  kind: 'info' | 'success' | 'error';
  message: string;
}

interface AppStoreState {
  activeSection: NavSection;
  selectedSubjectId: number | null;
  searchOpen: boolean;
  activeTimer: ActiveTimerState | null;
  expiredModalOpen: boolean;
  overdueRevisionsCount: number;
  dueTodayRevisionsCount: number;
  settings: AppSettings | null;
  dataVersion: number;
  toasts: ToastItem[];

  setSection: (section: NavSection, subjectId?: number | null) => void;
  setSearchOpen: (open: boolean) => void;
  setActiveTimer: (timer: ActiveTimerState | null) => void;
  setExpiredModalOpen: (open: boolean) => void;
  setRevisionBadges: (overdue: number, dueToday: number) => void;
  setSettings: (settings: AppSettings) => void;
  bumpDataVersion: () => void;
  pushToast: (kind: ToastItem['kind'], message: string) => void;
  dismissToast: (id: number) => void;
}

let toastCounter = 1;

export const useAppStore = create<AppStoreState>((set) => ({
  activeSection: 'dashboard',
  selectedSubjectId: null,
  searchOpen: false,
  activeTimer: null,
  expiredModalOpen: false,
  overdueRevisionsCount: 0,
  dueTodayRevisionsCount: 0,
  settings: null,
  dataVersion: 0,
  toasts: [],

  setSection: (section, subjectId) =>
    set((state) => ({
      activeSection: section,
      selectedSubjectId: subjectId !== undefined ? subjectId : state.selectedSubjectId,
    })),

  setSearchOpen: (open) => set({ searchOpen: open }),
  setActiveTimer: (timer) => set({ activeTimer: timer }),
  setExpiredModalOpen: (open) => set({ expiredModalOpen: open }),
  setRevisionBadges: (overdue, dueToday) =>
    set({ overdueRevisionsCount: overdue, dueTodayRevisionsCount: dueToday }),
  setSettings: (settings) => set({ settings }),
  bumpDataVersion: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),

  pushToast: (kind, message) => {
    const id = toastCounter++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, message }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
