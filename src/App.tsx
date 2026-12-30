import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { User } from '@supabase/supabase-js';
import { X } from 'lucide-react';
import type { AuthUserProfile } from '@shared/types';
import { LegacyMigrationModal } from '@/components/auth/LegacyMigrationModal';
import { PasswordRecoveryModal } from '@/components/auth/PasswordRecoveryModal';
import { FloatingChatbot } from '@/components/chat/FloatingChatbot';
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
  clearCachedProfileOnExplicitSignOut,
  getInitialOnlineStatus,
  isOfflineLocalUser,
  loadCachedUserProfile,
  OFFLINE_LOCAL_USER_ID,
  saveCachedUserProfile,
} from '@/services/offlineCache';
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
    setIsOnline,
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

  // Automatic online / offline connectivity detection
  useEffect(() => {
    setIsOnline(getInitialOnlineStatus());
    const handleOnline = () => {
      setIsOnline(true);
      pushToast('success', 'Back online — syncing changes...');
      void cloudSync.syncNow();
    };
    const handleOffline = () => {
      setIsOnline(false);
      pushToast('info', 'You are offline. Changes are saved safely on this device.');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [pushToast, setIsOnline]);

  // Apply theme & track OS preference when mode === 'system'
  useEffect(() => {
    const resolved = resolveEffectiveTheme(themeMode);
    applyThemeToDocument(resolved);
    setResolvedTheme(resolved);

    if (themeMode !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (ev: MediaQueryListEvent) => {
      const next = ev.matches ? 'dark' : 'light';
      applyThemeToDocument(next);
      setResolvedTheme(next);
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [themeMode, setResolvedTheme]);

  const hydrateWorkspaceForProfile = useCallback(
    async (profile: AuthUserProfile | null, syncWithCloud = true) => {
      if (!profile) {
        cloudSync.stop();
        clearCachedProfileOnExplicitSignOut();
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

      setAuthUser(profile);
      saveCachedUserProfile(profile);

      if (activeWorkspaceUserIdRef.current !== profile.id) {
        await window.studyforge.switchUserWorkspace(profile.id);
        activeWorkspaceUserIdRef.current = profile.id;
      }

      const [timer, settings, summary, legacy, outbox] = await Promise.all([
        window.studyforge.getTimerState(),
        window.studyforge.getSettings(),
        window.studyforge.getDashboardSummary(),
        window.studyforge.inspectLegacyData(),
        window.studyforge.syncGetOutbox().catch(() => []),
      ]);

      setActiveTimer(timer);
      if (timer.status === 'expired' && timer.remainingSeconds === 0) {
        setExpiredModalOpen(true);
      }
      setSettings(settings);
      setRevisionBadges(summary.overdueRevisionsCount, summary.dueTodayRevisionsCount);
      setLegacyMigration(legacy);
      useAppStore.getState().setSyncStatus({
        status:
          isOfflineLocalUser(profile.id) || navigator.onLine === false ? 'offline' : 'idle',
        pendingCount: outbox.length,
      });
      bumpDataVersion();
      setAuthChecked(true);

      if (syncWithCloud && !isOfflineLocalUser(profile.id) && navigator.onLine !== false) {
        const client = getSupabaseClient();
        if (client) {
          void client
            .from('user_profiles')
            .select('full_name, avatar_url, plan_tier, timezone')
            .eq('id', profile.id)
            .maybeSingle()
            .then(({ data }) => {
              if (data) {
                const updated: AuthUserProfile = {
                  ...profile,
                  fullName: data.full_name || profile.fullName,
                  avatarUrl: data.avatar_url ?? profile.avatarUrl,
                  planTier: (data.plan_tier as AuthUserProfile['planTier']) ?? 'free',
                  timezone: data.timezone || profile.timezone,
                };
                setAuthUser(updated);
                saveCachedUserProfile(updated);
              }
            });
        }
      }

      cloudSync.start(profile.id);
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

  const hydrateWorkspaceForUser = useCallback(
    async (user: User | null) => {
      if (!user) {
        await hydrateWorkspaceForProfile(null, false);
        return;
      }
      await hydrateWorkspaceForProfile(buildFallbackProfile(user), true);
    },
    [hydrateWorkspaceForProfile]
  );

  // Auth initialization, offline workspace fallback, deep link callback handling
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

    const cachedProfile = loadCachedUserProfile();

    // Always restore cached workspace IMMEDIATELY if the user signed in once:
    // never block startup on internet or ask to sign in again when offline.
    if (cachedProfile) {
      void hydrateWorkspaceForProfile(cachedProfile, navigator.onLine !== false);
    }

    if (!client) {
      if (!cachedProfile) {
        void hydrateWorkspaceForProfile(null, false);
      }
      return () => {
        mounted = false;
        offDeepLink();
      };
    }

    // Background session check only — never auto-logs out a previously signed-in user
    // when offline or when a token refresh fails without internet access.
    void client.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        if (data.session?.user) {
          void hydrateWorkspaceForUser(data.session.user);
        } else if (!cachedProfile) {
          void hydrateWorkspaceForProfile(null, false);
        }
      })
      .catch(() => {
        if (!mounted) return;
        if (!cachedProfile) {
          void hydrateWorkspaceForProfile(null, false);
        }
      });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryOpen(true);
      }
      if (event === 'SIGNED_OUT') {
        // Only exit workspace if the user explicitly clicked Sign Out (which clears cachedProfile)
        if (!loadCachedUserProfile()) {
          void hydrateWorkspaceForProfile(null, false);
        }
        return;
      }
      if (session?.user) {
        void hydrateWorkspaceForUser(session.user);
      }
    });

    return () => {
      mounted = false;
      offDeepLink();
      subscription.unsubscribe();
    };
  }, [configEpoch, hydrateWorkspaceForProfile, hydrateWorkspaceForUser, pushToast, setPasswordRecoveryOpen]);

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

  // Android hardware back button handling
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = CapApp.addListener('backButton', () => {
      const state = useAppStore.getState();
      if (state.chatOpen) {
        state.setChatOpen(false);
      } else if (state.searchOpen) {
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
      <div className="neural-canvas-bg flex h-[100dvh] w-screen flex-col items-center justify-center text-[var(--text-primary)]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
        <p className="mt-3 text-xs font-medium text-[var(--text-muted)]">
          Restoring STUDYFORGE workspace...
        </p>
      </div>
    );
  }

  const toastStack =
    toasts.length > 0 ? (
      <div className="fixed right-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[60] flex max-w-[calc(100vw-1.5rem)] flex-col gap-2 md:right-5 md:bottom-24">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`neural-card sf-modal-in flex items-center gap-3 rounded-xl px-4 py-2.5 text-xs font-medium shadow-lg ${
              t.kind === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-[#2a151b] dark:text-rose-200'
                : t.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-[#102922] dark:text-emerald-200'
                : 'border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)]'
            }`}
          >
            <span>{t.message}</span>
            <button
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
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
        <AuthPage
          onConfigChanged={() => setConfigEpoch((c) => c + 1)}
          onContinueOffline={() => {
            const existing = loadCachedUserProfile();
            const offlineProfile: AuthUserProfile = existing ?? {
              id: OFFLINE_LOCAL_USER_ID,
              email: 'offline@local.device',
              fullName: 'Offline Learner',
              avatarUrl: null,
              planTier: 'free',
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
              emailConfirmed: false,
              createdAt: new Date().toISOString(),
            };
            void hydrateWorkspaceForProfile(offlineProfile, false);
            pushToast('info', 'Offline mode active. Your study data is stored on this device.');
          }}
        />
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
    <div className="neural-canvas-bg flex h-[100dvh] w-screen overflow-hidden text-[var(--text-primary)]">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopHeader />
        <MiniTimerBar />
        <main className="flex-1 overflow-y-auto px-4 pt-3 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:px-7 md:pt-4 md:pb-24">
          <div key={activeSection} className="animate-neural-fade-up h-full">
            {renderSection()}
          </div>
        </main>
      </div>

      <FloatingChatbot />
      <GlobalSearchModal />
      <TimerExpiredModal />
      <PasswordRecoveryModal />
      <LegacyMigrationModal />

      {toastStack}
    </div>
  );
}

export default App;
