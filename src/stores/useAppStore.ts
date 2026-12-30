import { create } from 'zustand';
import type {
  ActiveTimerState,
  AppSettings,
  AuthUserProfile,
  LegacyMigrationSummary,
  NavSection,
  SyncStatusState,
} from '@shared/types';

export type AppNavSection = NavSection | 'calendar' | 'notes' | 'donate' | 'about';

export interface ToastItem {
  id: number;
  kind: 'info' | 'success' | 'error';
  message: string;
}

interface AppStoreState {
  activeSection: AppNavSection;
  selectedSubjectId: number | null;
  searchOpen: boolean;
  mobileNavOpen: boolean;
  chatOpen: boolean;
  isOnline: boolean;
  activeTimer: ActiveTimerState | null;
  expiredModalOpen: boolean;
  overdueRevisionsCount: number;
  dueTodayRevisionsCount: number;
  settings: AppSettings | null;
  dataVersion: number;
  toasts: ToastItem[];
  authUser: AuthUserProfile | null;
  authChecked: boolean;
  passwordRecoveryOpen: boolean;
  syncStatus: SyncStatusState;
  legacyMigration: LegacyMigrationSummary | null;

  setSection: (section: AppNavSection, subjectId?: number | null) => void;
  setSearchOpen: (open: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  setChatOpen: (open: boolean) => void;
  setIsOnline: (online: boolean) => void;
  setActiveTimer: (timer: ActiveTimerState | null) => void;
  setExpiredModalOpen: (open: boolean) => void;
  setRevisionBadges: (overdue: number, dueToday: number) => void;
  setSettings: (settings: AppSettings) => void;
  bumpDataVersion: () => void;
  pushToast: (kind: ToastItem['kind'], message: string) => void;
  dismissToast: (id: number) => void;
  setAuthUser: (user: AuthUserProfile | null) => void;
  setAuthChecked: (checked: boolean) => void;
  setPasswordRecoveryOpen: (open: boolean) => void;
  setSyncStatus: (patch: Partial<SyncStatusState>) => void;
  setLegacyMigration: (summary: LegacyMigrationSummary | null) => void;
}

let toastCounter = 1;

export const useAppStore = create<AppStoreState>((set) => ({
  activeSection: 'dashboard',
  selectedSubjectId: null,
  searchOpen: false,
  mobileNavOpen: false,
  chatOpen: false,
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  activeTimer: null,
  expiredModalOpen: false,
  overdueRevisionsCount: 0,
  dueTodayRevisionsCount: 0,
  settings: null,
  dataVersion: 0,
  toasts: [],
  authUser: null,
  authChecked: false,
  passwordRecoveryOpen: false,
  syncStatus: {
    status: 'idle',
    lastSyncedAt: null,
    pendingCount: 0,
    errorMessage: null,
  },
  legacyMigration: null,

  setSection: (section, subjectId) =>
    set((state) => ({
      activeSection: section,
      selectedSubjectId: subjectId !== undefined ? subjectId : state.selectedSubjectId,
      mobileNavOpen: false,
    })),

  setSearchOpen: (open) => set({ searchOpen: open }),
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  setChatOpen: (open) => set({ chatOpen: open }),
  setIsOnline: (isOnline) => set({ isOnline }),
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
  setAuthUser: (authUser) => set({ authUser }),
  setAuthChecked: (authChecked) => set({ authChecked }),
  setPasswordRecoveryOpen: (passwordRecoveryOpen) => set({ passwordRecoveryOpen }),
  setSyncStatus: (patch) =>
    set((s) => ({ syncStatus: { ...s.syncStatus, ...patch } })),
  setLegacyMigration: (legacyMigration) => set({ legacyMigration }),
}));
