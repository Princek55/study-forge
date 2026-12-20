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
} from 'lucide-react';
import { NEURAL_CONFIG } from '@/config/neuralConfig';
import { NeuralLogoMark } from '@/components/neural/NeuralLogo';
import { NeuralMemoji } from '@/components/neural/NeuralMemoji';
import { cloudSync } from '@/services/cloudSyncService';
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

  const handleLogout = async () => {
    setProfileOpen(false);
    cloudSync.stop();
    const client = getSupabaseClient();
    if (client) await client.auth.signOut();
    pushToast('info', 'Signed out cleanly.');
  };

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: typeof Moon }> = [
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <header className="relative z-30 flex shrink-0 items-center justify-between gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2.5 md:px-7 md:pt-4 md:pb-2">
      {/* Left: Mobile hamburger + logo OR Desktop Search */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation menu"
          className="neural-card relative rounded-xl p-2 text-[var(--text-secondary)] md:hidden"
        >
          <Menu className="h-4 w-4" />
          {overdueRevisionsCount > 0 && (
            <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-rose-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSection('dashboard')}
          className="flex items-center gap-1.5 md:hidden"
        >
          <NeuralLogoMark size={24} />
          <span className="text-sm font-bold tracking-wider text-[var(--text-primary)]">
            {NEURAL_CONFIG.productName}
          </span>
        </button>

        {/* Desktop global search trigger */}
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="neural-card hidden w-full max-w-md items-center justify-between rounded-full px-4 py-2 text-xs text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] md:flex"
        >
          <span className="flex items-center gap-2.5">
            <Search className="h-4 w-4" />
            Search anything...
          </span>
          <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            ⌘ K
          </kbd>
        </button>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Global search"
          className="neural-card rounded-full p-2 text-[var(--text-secondary)] md:hidden"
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
            className="neural-card flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:border-[#7657D9]/50 hover:text-[var(--text-primary)]"
          >
            {resolvedTheme === 'light' ? (
              <Sun className="h-4 w-4 text-amber-500" />
            ) : (
              <Moon className="h-4 w-4 text-[#7397E8]" />
            )}
          </button>

          {themeOpen && (
            <div className="neural-card absolute right-0 mt-2 w-36 rounded-2xl p-1.5 shadow-2xl">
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
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                      active
                        ? 'bg-[#7657D9]/18 text-[#8E72F5]'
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
            className="neural-card relative flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:border-[#7657D9]/50 hover:text-[var(--text-primary)]"
          >
            <Bell className="h-4 w-4" />
            {totalAlerts > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-[var(--bg-card)]" />
            )}
          </button>

          {notifOpen && (
            <div className="neural-card absolute right-0 mt-2 w-72 rounded-2xl p-3 shadow-2xl">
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
                    className="flex w-full items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-left text-xs text-rose-400 hover:bg-rose-500/15"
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
                    className="flex w-full items-center gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-left text-xs text-amber-400 hover:bg-amber-500/15"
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
                    className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-xs hover:border-[#7657D9]/40"
                  >
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[#7397E8]" />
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
            className="neural-card flex items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1 transition hover:border-[#7657D9]/50"
          >
            <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#7657D9]/30 to-[#7397E8]/25">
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
            <div className="neural-card absolute right-0 mt-2 w-56 rounded-2xl p-2 shadow-2xl">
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
                  AI Companion
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-surface)] p-1">
                  {(['male', 'female'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setMemojiGender(g)}
                      className={`rounded-lg py-1 text-[11px] font-medium capitalize transition ${
                        memojiGender === g
                          ? 'bg-[#7657D9] text-white'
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
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <Settings className="h-3.5 w-3.5" /> Settings &amp; Account
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-rose-400 hover:bg-rose-500/12"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
