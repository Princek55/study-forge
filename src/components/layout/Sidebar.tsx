import React from 'react';
import {
  BarChart3,
  BookOpen,
  Bot,
  BrainCircuit,
  CalendarRange,
  CheckSquare,
  Cloud,
  CloudOff,
  Flame,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { NavSection } from '@shared/types';
import { cloudSync } from '@/services/cloudSyncService';
import { getSupabaseClient } from '@/services/supabaseClient';
import { useAppStore } from '@/stores/useAppStore';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'subjects', label: 'My Subjects', icon: BookOpen },
  { id: 'today', label: "Today's Study", icon: CheckSquare },
  { id: 'weekly', label: 'Weekly Planner', icon: CalendarRange },
  { id: 'revisions', label: 'Revision Center', icon: RotateCcw },
  { id: 'focus', label: 'Focus Mode', icon: Headphones },
  { id: 'ai', label: 'AI Assistant', icon: Bot },
  { id: 'recall', label: 'Active Recall', icon: BrainCircuit },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'exams', label: 'Exam Planner', icon: GraduationCap },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar() {
  const {
    activeSection,
    setSection,
    setSearchOpen,
    mobileNavOpen,
    setMobileNavOpen,
    overdueRevisionsCount,
    dueTodayRevisionsCount,
    authUser,
    syncStatus,
    pushToast,
  } = useAppStore();

  const handleLogout = async () => {
    const client = getSupabaseClient();
    cloudSync.stop();
    if (client) {
      await client.auth.signOut();
    }
    pushToast('info', 'Signed out cleanly.');
  };

  const renderContent = (isMobileDrawer: boolean) => (
    <aside className="flex h-full w-64 flex-col border-r border-[#23293B] bg-[#10131C] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:w-60 md:pt-0 md:pb-0">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-[#23293B] px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#7C5CFC]/40 bg-[#7C5CFC]/15 text-[#A78BFA]">
            <Flame className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wider text-white">STUDYFORGE</div>
            <div className="text-[11px] text-[#7B849C]">Personal Study OS</div>
          </div>
        </div>

        {isMobileDrawer && (
          <button
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[#8C95AD] hover:bg-[#1A1F2E] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Global Search trigger */}
      <div className="px-3 pt-3 pb-2">
        <button
          onClick={() => {
            setMobileNavOpen(false);
            setSearchOpen(true);
          }}
          className="flex w-full items-center justify-between rounded-lg border border-[#242A3C] bg-[#161A27] px-3 py-2 text-xs text-[#8C95AD] transition hover:border-[#3A435E] hover:text-white"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            Search anything...
          </span>
          <kbd className="hidden rounded border border-[#2B3348] bg-[#10131C] px-1.5 py-0.5 font-mono text-[10px] text-[#7D869E] md:inline-block">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          const isRevision = item.id === 'revisions';
          const badgeCount = isRevision ? overdueRevisionsCount + dueTodayRevisionsCount : 0;

          return (
            <button
              key={item.id}
              onClick={() => setSection(item.id)}
              className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition md:py-2 ${
                active
                  ? 'border border-[#7C5CFC]/30 bg-[#7C5CFC]/12 text-white'
                  : 'border border-transparent text-[#9BA4BA] hover:bg-[#171B28] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 transition ${
                    active ? 'text-[#A78BFA]' : 'text-[#737C95] group-hover:text-[#A5AFC7]'
                  }`}
                />
                <span>{item.label}</span>
              </span>

              {isRevision && badgeCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    overdueRevisionsCount > 0
                      ? 'border border-rose-500/35 bg-rose-500/20 text-rose-300'
                      : 'border border-[#3B82F6]/35 bg-[#3B82F6]/20 text-[#93C5FD]'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer: Sync Status & Account */}
      <div className="space-y-2.5 border-t border-[#23293B] px-3.5 py-3 text-[11px] text-[#757E96]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {syncStatus.status === 'offline' ? (
              <CloudOff className="h-3.5 w-3.5 text-amber-400" />
            ) : syncStatus.status === 'error' ? (
              <CloudOff className="h-3.5 w-3.5 text-rose-400" />
            ) : (
              <Cloud
                className={`h-3.5 w-3.5 ${
                  syncStatus.status === 'syncing'
                    ? 'text-[#A78BFA]'
                    : 'text-emerald-400'
                }`}
              />
            )}
            <span className="truncate">
              {syncStatus.status === 'syncing'
                ? 'Syncing cloud...'
                : syncStatus.status === 'offline'
                ? `Offline (${syncStatus.pendingCount} queued)`
                : syncStatus.status === 'error'
                ? 'Sync error'
                : syncStatus.pendingCount > 0
                ? `${syncStatus.pendingCount} pending sync`
                : 'Cloud Synced · SQLite'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void cloudSync.syncNow()}
            title="Sync now"
            className="rounded p-1 text-[#8C95AD] hover:bg-[#1A1F2E] hover:text-white"
          >
            <RefreshCw
              className={`h-3 w-3 ${syncStatus.status === 'syncing' ? 'animate-spin' : ''}`}
            />
          </button>
        </div>

        {authUser && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#22283A] bg-[#141824] px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => setSection('settings')}
              className="min-w-0 flex-1 text-left"
              title="Account Settings"
            >
              <div className="truncate text-[11px] font-medium text-white">
                {authUser.fullName || authUser.email}
              </div>
              <div className="truncate text-[10px] text-[#7D869E]">{authUser.email}</div>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="rounded-md p-1.5 text-[#8C95AD] hover:bg-[#23293B] hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden h-full shrink-0 md:flex">{renderContent(false)}</div>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/65 backdrop-blur-xs md:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <div className="h-full" onClick={(e) => e.stopPropagation()}>
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
