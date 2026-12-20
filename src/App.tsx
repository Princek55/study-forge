import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { User } from '@supabase/supabase-js';
import { X } from 'lucide-react';
import type { AuthUserProfile } from '@shared/types';
import { LegacyMigrationModal } from '@/components/auth/LegacyMigrationModal';
import { PasswordRecoveryModal } from '@/components/auth/PasswordRecoveryModal';
import { GlobalSearchModal } from '@/components/layout/GlobalSearchModal';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopHeader } from '@/components/layout/TopHeader';
import { MiniTimerBar } from '@/components/timer/MiniTimerBar';
import { TimerExpiredModal } from '@/components/timer/TimerExpiredModal';
import { useCalendarReminders } from '@/hooks/useCalendarReminders';
import { AboutPage } from '@/pages/AboutPage';
import { ActiveRecallPage } from '@/pages/ActiveRecallPage';
import { AiAssistantPage } from '@/pages/AiAssistantPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { AuthPage } from '@/pages/AuthPage';
import { CalendarPage } from '@/pages/CalendarPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DonatePage } from '@/pages/DonatePage';
import { ExamPlannerPage } from '@/pages/ExamPlannerPage';
import { FocusModePage } from '@/pages/FocusModePage';
import { NotesPage } from '@/pages/NotesPage';
import { RevisionCenterPage } from '@/pages/RevisionCenterPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { SubjectsPage } from '@/pages/SubjectsPage';
import { TodayStudyPage } from '@/pages/TodayStudyPage';
import { WeeklyPlannerPage } from '@/pages/WeeklyPlannerPage';
import { cloudSync } from '@/services/cloudSyncService';
import {
  extractAuthErrorFromUrl,
  getSupabaseClient,
  handleSupabaseAuthRedirectUrl,
  usesExternalOAuthBrowser,
} from '@/services/supabaseClient';
import { useAppStore } from '@/stores/useAppStore';
import {
  applyThemeToDocument,
  resolveEffectiveTheme,
  useUiPreferences,
} from '@/stores/useUiPreferences';

function buildFallbackProfile(user: User): AuthUserProfile {
  const metaName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === 'string'
      ? user.user_metadata.name
      : typeof user.user_metadata?.user_name === 'string'
      ? user.user_metadata.user_name
      : typeof user.user_metadata?.preferred_username === 'string'
      ? user.user_metadata.preferred_username
      : '';
  return {
    id: user.id,
    email: user.email ?? '',
    fullName: metaName,
    avatarUrl:
      typeof user.user_metadata?.avatar_url === 'string'
        ? user.user_metadata.avatar_url
        : null,
    planTier: 'free',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    emailConfirmed: Boolean(user.email_confirmed_at),
    createdAt: user.created_at ?? new Date().toISOString(),
  };
}

export function App() {
  const {
    activeSection,
    setActiveTimer,
    setExpiredModalOpen,
    setRevisionBadges,
    setSettings,
    toasts,
    dismissToast,
    authUser,
    authChecked,
    setAuthUser,
    setAuthChecked,
    setPasswordRecoveryOpen,
    setLegacyMigration,
    dataVersion,
    bumpDataVersion,
    pushToast,
  } = useAppStore();

  const { themeMode, setResolvedTheme } = useUiPreferences();
  const [configEpoch, setConfigEpoch] = useState(0);
  const activeWorkspaceUserIdRef = useRef<string | null>(null);
  const lastSyncedDataVersionRef = useRef<number>(0);

  // Schedule local/browser calendar event reminders
  useCalendarReminders();

  // Apply theme & track OS preference when mode === 'system'
  useEffect(() => {
    const resolved = resolveEffectiveTheme(themeMode);
    applyThemeToDocument(resolved);
    setResolvedTheme(resolved);

    if (themeMode !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handler = (ev: MediaQueryListEvent) => {
      const next = ev.matches ? 'light' : 'dark';
      applyThemeToDocument(next);
      setResolvedTheme(next);
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [themeMode, setResolvedTheme]);

  const hydrateWorkspaceForUser = useCallback(
    async (user: User | null) => {
      if (!user) {
        cloudSync.stop();
        if (activeWorkspaceUserIdRef.current !== null) {
          await window.studyforge.switchUserWorkspace(null);
          activeWorkspaceUserIdRef.current = null;
        }
        setAuthUser(null);
        setLegacyMigration(null);
        setActiveTimer(null);
        setRevisionBadges(0, 0);
        setAuthChecked(true);
        return;
      }

      const fallbackProfile = buildFallbackProfile(user);
      setAuthUser(fallbackProfile);

      if (activeWorkspaceUserIdRef.current !== user.id) {
        await window.studyforge.switchUserWorkspace(user.id);
        activeWorkspaceUserIdRef.current = user.id;
      }

      const [timer, settings, summary, legacy] = await Promise.all([
        window.studyforge.getTimerState(),
        window.studyforge.getSettings(),
        window.studyforge.getDashboardSummary(),
        window.studyforge.inspectLegacyData(),
      ]);

      setActiveTimer(timer);
      if (timer.status === 'expired' && timer.remainingSeconds === 0) {
        setExpiredModalOpen(true);
      }
      setSettings(settings);
      setRevisionBadges(summary.overdueRevisionsCount, summary.dueTodayRevisionsCount);
      setLegacyMigration(legacy);
      bumpDataVersion();
      setAuthChecked(true);

      const client = getSupabaseClient();
      if (client && navigator.onLine !== false) {
        void client
          .from('user_profiles')
          .select('full_name, avatar_url, plan_tier, timezone')
          .eq('id', user.id)
          .maybeSingle()
          .then(({ data }) => {
            if (data) {
              setAuthUser({
                ...fallbackProfile,
                fullName: data.full_name || fallbackProfile.fullName,
                avatarUrl: data.avatar_url ?? fallbackProfile.avatarUrl,
                planTier: (data.plan_tier as AuthUserProfile['planTier']) ?? 'free',
                timezone: data.timezone || fallbackProfile.timezone,
              });
            }
          });
      }

      cloudSync.start(user.id);
    },
    [
      bumpDataVersion,
      setActiveTimer,
      setAuthChecked,
      setAuthUser,
      setExpiredModalOpen,
      setLegacyMigration,
      setRevisionBadges,
      setSettings,
    ]
  );

  // Auth initialization, deep link callback handling, and session change listener
  useEffect(() => {
    let mounted = true;
    const client = getSupabaseClient();

    const processUrl = async (url: string) => {
      const res = await handleSupabaseAuthRedirectUrl(url);
      if (!mounted) return;
      if (res.error) {
        pushToast('error', res.error);
      } else if (res.isRecovery) {
        setPasswordRecoveryOpen(true);
      }
    };

    if (typeof window !== 'undefined') {
      const urlError = extractAuthErrorFromUrl(window.location.href);
      if (urlError) {
        pushToast('error', urlError);
        if (window.history?.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } else if (
        usesExternalOAuthBrowser() &&
        (window.location.hash.includes('access_token') ||
          window.location.search.includes('code='))
      ) {
        void processUrl(window.location.href).then(() => {
          if (window.history?.replaceState) {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        });
      }
    }

    const offDeepLink = window.studyforge.onAuthDeepLink((url) => {
      void processUrl(url);
    });

    if (!client) {
      void hydrateWorkspaceForUser(null);
      return () => {
        mounted = false;
        offDeepLink();
      };
    }

    void client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      void hydrateWorkspaceForUser(data.session?.user ?? null);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryOpen(true);
      }
      void hydrateWorkspaceForUser(session?.user ?? null);
    });

    return () => {
      mounted = false;
      offDeepLink();
      subscription.unsubscribe();
    };
  }, [configEpoch, hydrateWorkspaceForUser, pushToast, setPasswordRecoveryOpen]);

  // Timer IPC events
  useEffect(() => {
    const offUpdate = window.studyforge.onTimerUpdate((state) => {
      setActiveTimer(state);
    });
    const offExpired = window.studyforge.onTimerExpired((state) => {
      setActiveTimer(state);
      setExpiredModalOpen(true);
      cloudSync.scheduleSync(500);
    });

    return () => {
      offUpdate();
      offExpired();
    };
  }, [setActiveTimer, setExpiredModalOpen]);

  // Trigger near-instant cloud push when local dataVersion changes
  useEffect(() => {
    if (!authUser) return;
    if (dataVersion === lastSyncedDataVersionRef.current) return;
    lastSyncedDataVersionRef.current = dataVersion;
    const status = useAppStore.getState().syncStatus.status;
    if (status !== 'syncing') {
      cloudSync.scheduleSync(600);
    }
  }, [authUser, dataVersion]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = CapApp.addListener('backButton', () => {
      const state = useAppStore.getState();
      if (state.searchOpen) {
        state.setSearchOpen(false);
      } else if (state.mobileNavOpen) {
        state.setMobileNavOpen(false);
      } else if (state.activeSection !== 'dashboard') {
        state.setSection('dashboard');
      } else {
        void CapApp.exitApp();
      }
    });

    return () => {
      void listenerPromise.then((h) => h.remove());
    };
  }, []);

  if (!authChecked) {
    return (
      <div className="neural-canvas-bg flex h-screen w-screen flex-col items-center justify-center text-[var(--text-primary)]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#7657D9] border-t-transparent" />
        <p className="mt-3 text-xs text-[var(--text-muted)]">Restoring STUDYFORGE workspace...</p>
      </div>
    );
  }

  const toastStack =
    toasts.length > 0 ? (
      <div className="fixed right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 flex max-w-[calc(100vw-1.5rem)] flex-col gap-2 md:right-5 md:bottom-5">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`neural-glass flex items-center gap-3 rounded-xl px-4 py-2.5 text-xs shadow-xl ${
              t.kind === 'error'
                ? 'border-rose-500/45 text-rose-400'
                : t.kind === 'success'
                ? 'border-emerald-500/45 text-emerald-400'
                : 'border-[#7397E8]/45 text-[var(--text-primary)]'
            }`}
          >
            <span>{t.message}</span>
            <button
              onClick={() => dismissToast(t.id)}
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    ) : null;

  if (!authUser) {
    return (
      <>
        <AuthPage onConfigChanged={() => setConfigEpoch((c) => c + 1)} />
        <PasswordRecoveryModal />
        {toastStack}
      </>
    );
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardPage />;
      case 'subjects':
        return <SubjectsPage />;
      case 'today':
        return <TodayStudyPage />;
      case 'weekly':
        return <WeeklyPlannerPage />;
      case 'revisions':
        return <RevisionCenterPage />;
      case 'focus':
        return <FocusModePage />;
      case 'ai':
        return <AiAssistantPage />;
      case 'notes':
        return <NotesPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'recall':
        return <ActiveRecallPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'exams':
        return <ExamPlannerPage />;
      case 'donate':
        return <DonatePage />;
      case 'about':
        return <AboutPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="neural-canvas-bg flex h-screen w-screen overflow-hidden text-[var(--text-primary)]">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopHeader />
        <MiniTimerBar />
        <main className="flex-1 overflow-y-auto px-4 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-7 md:pt-3">
          {renderSection()}
        </main>
      </div>

      <GlobalSearchModal />
      <TimerExpiredModal />
      <PasswordRecoveryModal />
      <LegacyMigrationModal />

      {toastStack}
    </div>
  );
}

export default App;
