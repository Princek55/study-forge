import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronDown,
  LogOut,
  Menu,
  Monitor,
  Moon,
  RotateCcw,
  Search,
  Settings,
  Sun,
  WifiOff,
} from 'lucide-react';
import { NEURAL_CONFIG } from '@/config/neuralConfig';
import { NeuralLogoMark } from '@/components/neural/NeuralLogo';
import { NeuralMemoji } from '@/components/neural/NeuralMemoji';
import { cloudSync } from '@/services/cloudSyncService';
import {
  clearCachedProfileOnExplicitSignOut,
  isOfflineLocalUser,
} from '@/services/offlineCache';
import { getSupabaseClient } from '@/services/supabaseClient';
import { useAppStore } from '@/stores/useAppStore';
import { useUiPreferences, type ThemeMode } from '@/stores/useUiPreferences';

export function TopHeader() {
  const {
    setSection,
    setSearchOpen,
    setMobileNavOpen,
    overdueRevisionsCount,
    dueTodayRevisionsCount,
    authUser,
    isOnline,
    pushToast,
  } = useAppStore();

  const {
    themeMode,
    resolvedTheme,
    setThemeMode,
    memojiGender,
    setMemojiGender,
    calendarEvents,
  } = useUiPreferences();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
      if (themeRef.current && !themeRef.current.contains(target)) setThemeOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const todayIso = new Date().toISOString().slice(0, 10);
  const upcomingEvents = calendarEvents
    .filter((ev) => ev.date >= todayIso)
    .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))
    .slice(0, 3);

  const totalAlerts = overdueRevisionsCount + dueTodayRevisionsCount + upcomingEvents.length;

  const isLocalOnlyUser = isOfflineLocalUser(authUser?.id);

  const handleLogout = async () => {
    setProfileOpen(false);
    cloudSync.stop();
    clearCachedProfileOnExplicitSignOut();
    if (!isLocalOnlyUser) {
      const client = getSupabaseClient();
      if (client) await client.auth.signOut();
      pushToast('info', 'Signed out cleanly.');
    } else {
      useAppStore.getState().setAuthUser(null);
      useAppStore.getState().setActiveTimer(null);
      pushToast('info', 'Sign in to enable cloud sync.');
    }
  };

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: typeof Moon }> = [
    { id: 'light', label: 'Light (Sky)', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <header className="relative z-30 flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 pt-[calc(0.65rem+env(safe-area-inset-top))] pb-2.5 md:px-7 md:pt-3 md:pb-3">
      {/* Left: Mobile hamburger + logo OR Desktop Search */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation menu"
          className="sf-btn-secondary relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl md:hidden"
        >
          <Menu className="h-4.5 w-4.5" />
          {overdueRevisionsCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-[var(--bg-card)]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSection('dashboard')}
          className="flex items-center gap-2 md:hidden"
        >
          <NeuralLogoMark size={26} />
          <span className="text-sm font-bold tracking-wider text-[var(--text-primary)]">
            {NEURAL_CONFIG.productName}
          </span>
        </button>

        {/* Desktop global search trigger */}
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="sf-btn-secondary hidden w-full max-w-md items-center justify-between rounded-full px-4 py-2 text-xs text-[var(--text-muted)] md:flex"
        >
          <span className="flex items-center gap-2.5">
            <Search className="h-4 w-4 text-[var(--accent-primary)]" />
            Search subjects, topics, notes...
          </span>
          <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2">
        {!isOnline && (
          <span
            title="Offline mode active"
            className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
          >
            <WifiOff className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Offline</span>
          </span>
        )}

        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Global search"
          className="sf-btn-secondary flex h-10 w-10 items-center justify-center rounded-full md:hidden"
        >
          <Search className="h-4 w-4" />
        </button>

        {/* Theme Switcher */}
        <div ref={themeRef} className="relative">
          <button
            type="button"
            onClick={() => setThemeOpen((v) => !v)}
            aria-label="Change theme"
            title={`Theme: ${themeMode}`}
            className="sf-btn-secondary flex h-10 w-10 items-center justify-center rounded-full"
          >
            {resolvedTheme === 'light' ? (
              <Sun className="h-4 w-4 text-[var(--accent-primary)]" />
            ) : (
              <Moon className="h-4 w-4 text-[var(--accent-primary)]" />
            )}
          </button>

          {themeOpen && (
            <div className="neural-card sf-menu-pop absolute right-0 mt-2 w-40 rounded-2xl p-1.5 shadow-xl">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setThemeMode(opt.id);
                      setThemeOpen(false);
                    }}
                    className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Notifications"
            className="sf-btn-secondary relative flex h-10 w-10 items-center justify-center rounded-full"
          >
            <Bell className="h-4 w-4" />
            {totalAlerts > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-[var(--bg-card)]" />
            )}
          </button>

          {notifOpen && (
            <div className="neural-card sf-menu-pop absolute right-0 mt-2 w-72 rounded-2xl p-3 shadow-xl">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Notifications
                </span>
                <span className="text-[10.5px] text-[var(--text-muted)] tabular-nums">
                  {totalAlerts} item{totalAlerts === 1 ? '' : 's'}
                </span>
              </div>

              <div className="space-y-1.5">
                {overdueRevisionsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      setSection('revisions');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-left text-xs text-rose-700 hover:bg-rose-100 dark:border-rose-500/25 dark:bg-rose-500/12 dark:text-rose-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {overdueRevisionsCount} overdue revision
                      {overdueRevisionsCount > 1 ? 's' : ''}
                    </span>
                  </button>
                )}

                {dueTodayRevisionsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      setSection('revisions');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs text-amber-800 hover:bg-amber-100 dark:border-amber-500/25 dark:bg-amber-500/12 dark:text-amber-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    <span>{dueTodayRevisionsCount} revision(s) due today</span>
                  </button>
                )}

                {upcomingEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      setSection('calendar');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-xs hover:border-[var(--accent-primary)]"
                  >
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-[var(--text-primary)]">
                        {ev.title}
                      </div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">
                        {ev.date} · {ev.startTime}
                      </div>
                    </div>
                  </button>
                ))}

                {totalAlerts === 0 && (
                  <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                    All caught up! No pending alerts.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile / Avatar Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            aria-label="Account menu"
            className="sf-btn-secondary flex h-10 items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1"
          >
            <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)]">
              <NeuralMemoji
                gender={memojiGender}
                expression="happy"
                size={28}
                interactive={false}
                showOrb={false}
              />
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </button>

          {profileOpen && (
            <div className="neural-card sf-menu-pop absolute right-0 mt-2 w-56 rounded-2xl p-2 shadow-xl">
              {authUser && (
                <div className="mb-2 border-b border-[var(--border-subtle)] px-2.5 pb-2">
                  <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {authUser.fullName || 'Student'}
                  </div>
                  <div className="truncate text-[11px] text-[var(--text-muted)]">
                    {authUser.email}
                  </div>
                </div>
              )}

              <div className="mb-2 px-2">
                <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  AI Voice &amp; Avatar
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-surface)] p-1">
                  {(['male', 'female'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setMemojiGender(g)}
                      className={`min-h-[34px] rounded-lg py-1 text-[11px] font-semibold capitalize transition ${
                        memojiGender === g
                          ? 'bg-[var(--accent-primary)] text-white dark:text-[#082f49]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setSection('settings');
                }}
                className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <Settings className="h-3.5 w-3.5" /> Settings &amp; Voices
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium ${
                  isLocalOnlyUser
                    ? 'text-[var(--accent-text)] hover:bg-[var(--accent-soft)]'
                    : 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/12'
                }`}
              >
                <LogOut className="h-3.5 w-3.5" /> {isLocalOnlyUser ? 'Sign In' : 'Sign Out'}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
