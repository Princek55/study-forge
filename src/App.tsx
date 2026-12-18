import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { User } from '@supabase/supabase-js';
import { Flame, Menu, Search, X } from 'lucide-react';
import type { AuthUserProfile } from '@shared/types';
import { LegacyMigrationModal } from '@/components/auth/LegacyMigrationModal';
import { PasswordRecoveryModal } from '@/components/auth/PasswordRecoveryModal';
import { GlobalSearchModal } from '@/components/layout/GlobalSearchModal';
import { Sidebar } from '@/components/layout/Sidebar';
import { MiniTimerBar } from '@/components/timer/MiniTimerBar';
import { TimerExpiredModal } from '@/components/timer/TimerExpiredModal';
import { ActiveRecallPage } from '@/pages/ActiveRecallPage';
import { AiAssistantPage } from '@/pages/AiAssistantPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { AuthPage } from '@/pages/AuthPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ExamPlannerPage } from '@/pages/ExamPlannerPage';
import { FocusModePage } from '@/pages/FocusModePage';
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
    setSection,
    setSearchOpen,
    setMobileNavOpen,
    overdueRevisionsCount,
    dueTodayRevisionsCount,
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

  const [configEpoch, setConfigEpoch] = useState(0);
  const activeWorkspaceUserIdRef = useRef<string | null>(null);
  const lastSyncedDataVersionRef = useRef<number>(0);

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

      // Fetch cloud profile in background (non-blocking for offline startup)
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
        (window.location.hash.includes('access_token') || window.location.search.includes('code='))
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
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0C0E14] text-[#E6E8F0]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#7C5CFC] border-t-transparent" />
        <p className="mt-3 text-xs text-[#8C95AD]">Restoring secure workspace...</p>
      </div>
    );
  }

  const toastStack =
    toasts.length > 0 ? (
      <div className="fixed right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 flex max-w-[calc(100vw-1.5rem)] flex-col gap-2 md:right-5 md:bottom-5">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 text-xs shadow-xl ${
              t.kind === 'error'
                ? 'border-rose-500/40 bg-[#1F141A] text-rose-200'
                : t.kind === 'success'
                ? 'border-emerald-500/40 bg-[#121F1A] text-emerald-200'
                : 'border-[#3B82F6]/40 bg-[#131926] text-[#DBEAFE]'
            }`}
          >
            <span>{t.message}</span>
            <button onClick={() => dismissToast(t.id)} className="opacity-70 hover:opacity-100">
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
      case 'recall':
        return <ActiveRecallPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'exams':
        return <ExamPlannerPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  const revisionBadge = overdueRevisionsCount + dueTodayRevisionsCount;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0C0E14] text-[#E6E8F0]">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile header bar */}
        <header className="flex shrink-0 items-center justify-between border-b border-[#23293B] bg-[#10131C] px-3.5 pt-[calc(0.65rem+env(safe-area-inset-top))] pb-2.5 md:hidden">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="relative rounded-lg border border-[#252B3D] bg-[#161A27] p-2 text-[#CBD2E3]"
            >
              <Menu className="h-4 w-4" />
              {revisionBadge > 0 && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-rose-500" />
              )}
            </button>
            <button
              onClick={() => setSection('dashboard')}
              className="flex items-center gap-2 text-left"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#7C5CFC]/40 bg-[#7C5CFC]/15 text-[#A78BFA]">
                <Flame className="h-3.5 w-3.5" />
              </span>
              <span className="text-sm font-bold tracking-wider text-white">STUDYFORGE</span>
            </button>
          </div>

          <button
            onClick={() => setSearchOpen(true)}
            aria-label="Global search"
            className="rounded-lg border border-[#252B3D] bg-[#161A27] p-2 text-[#CBD2E3]"
          >
            <Search className="h-4 w-4" />
          </button>
        </header>

        <MiniTimerBar />
        <main className="flex-1 overflow-y-auto px-3.5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-7 md:py-6">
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
