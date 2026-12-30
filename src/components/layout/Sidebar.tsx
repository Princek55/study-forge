import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  BrainCircuit,
  Calendar,
  CalendarRange,
  CheckSquare,
  ChevronDown,
  Cloud,
  CloudOff,
  Coffee,
  FileText,
  GraduationCap,
  Headphones,
  Home,
  LogOut,
  RefreshCw,
  RotateCcw,
  Settings,
  X,
} from 'lucide-react';
import { NEURAL_CONFIG } from '@/config/neuralConfig';
import { NeuralLogoMark, RexifyLogoMark } from '@/components/neural/NeuralLogo';
import { cloudSync } from '@/services/cloudSyncService';
import {
  clearCachedProfileOnExplicitSignOut,
  isOfflineLocalUser,
} from '@/services/offlineCache';
import { getSupabaseClient } from '@/services/supabaseClient';
import { useAppStore, type AppNavSection } from '@/stores/useAppStore';

const PRIMARY_NAV: Array<{
  id: AppNavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'subjects', label: 'My Learning', icon: BookOpen },
  { id: 'notes', label: 'Notes', icon: FileText },
  { id: 'focus', label: 'Focus Room', icon: Headphones },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const STUDY_TOOLS_NAV: Array<{
  id: AppNavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'today', label: "Today's Study", icon: CheckSquare },
  { id: 'weekly', label: 'Weekly Planner', icon: CalendarRange },
  { id: 'revisions', label: 'Revision Center', icon: RotateCcw },
  { id: 'recall', label: 'Active Recall', icon: BrainCircuit },
  { id: 'exams', label: 'Exam Planner', icon: GraduationCap },
];

export function Sidebar() {
  const {
    activeSection,
    setSection,
    mobileNavOpen,
    setMobileNavOpen,
    overdueRevisionsCount,
    dueTodayRevisionsCount,
    authUser,
    syncStatus,
    isOnline,
    pushToast,
  } = useAppStore();

  const isToolActive = STUDY_TOOLS_NAV.some((t) => t.id === activeSection);
  const [toolsExpanded, setToolsExpanded] = useState(isToolActive);
  const revisionBadge = overdueRevisionsCount + dueTodayRevisionsCount;

  const isLocalOnlyUser = isOfflineLocalUser(authUser?.id);

  const handleLogout = async () => {
    cloudSync.stop();
    clearCachedProfileOnExplicitSignOut();
    if (!isLocalOnlyUser) {
      const client = getSupabaseClient();
      if (client) {
        await client.auth.signOut();
      }
      pushToast('info', 'Signed out cleanly.');
    } else {
      useAppStore.getState().setAuthUser(null);
      useAppStore.getState().setActiveTimer(null);
      pushToast('info', 'Sign in to sync your study progress across devices.');
    }
  };

  const renderContent = (isMobileDrawer: boolean) => (
    <aside
      className="flex h-full w-64 flex-col border-r pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:w-[240px] md:pt-0 md:pb-0"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-4">
        <button
          type="button"
          onClick={() => setSection('dashboard')}
          className="sf-press flex items-center gap-2.5 text-left"
        >
          <NeuralLogoMark size={34} />
          <div>
            <div className="text-[15px] font-bold tracking-wider text-[var(--text-primary)]">
              {NEURAL_CONFIG.productName}
            </div>
            <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
              {NEURAL_CONFIG.tagline}
            </div>
          </div>
        </button>

        {isMobileDrawer && (
          <button
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        )}
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setSection(item.id)}
              className={`sf-press group flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-[18px] w-[18px] transition-colors ${
                    active
                      ? 'text-[var(--accent-primary)]'
                      : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                  }`}
                />
                <span>{item.label}</span>
              </span>
            </button>
          );
        })}

        {/* Collapsible Study Tools */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setToolsExpanded((v) => !v)}
            className="flex min-h-[36px] w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold tracking-wider text-[var(--text-faint)] uppercase transition hover:text-[var(--text-secondary)]"
          >
            <span className="flex items-center gap-2">
              Study Tools
              {revisionBadge > 0 && !toolsExpanded && (
                <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-700 tabular-nums dark:bg-rose-500/20 dark:text-rose-300">
                  {revisionBadge}
                </span>
              )}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                toolsExpanded || isToolActive ? 'rotate-180' : ''
              }`}
            />
          </button>

          {(toolsExpanded || isToolActive) && (
            <div className="mt-1 space-y-0.5">
              {STUDY_TOOLS_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                const isRevision = item.id === 'revisions';
                return (
                  <button
                    key={item.id}
                    onClick={() => setSection(item.id)}
                    className={`sf-press group flex min-h-[40px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 ${
                          active
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-faint)] group-hover:text-[var(--text-secondary)]'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {isRevision && revisionBadge > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                          overdueRevisionsCount > 0
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                            : 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        }`}
                      >
                        {revisionBadge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      {/* Bottom section: Buy Me a Coffee + Rexify Studio About Card + Sync + Version */}
      <div className="space-y-3 px-3 pt-2 pb-3.5">
        <button
          type="button"
          onClick={() => setSection('donate')}
          className={`sf-btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[13px] ${
            activeSection === 'donate'
              ? 'ring-2 ring-[var(--accent-secondary)] ring-offset-2 ring-offset-[var(--bg-sidebar)]'
              : ''
          }`}
        >
          <Coffee className="h-4 w-4" />
          <span>Buy Me a Coffee</span>
        </button>

        {/* Rexify Studio About Card */}
        <button
          type="button"
          onClick={() => setSection('about')}
          className={`neural-card-interactive group w-full rounded-2xl border p-3 text-left transition ${
            activeSection === 'about'
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <RexifyLogoMark size={24} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {NEURAL_CONFIG.companyName}
              </div>
              <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--text-muted)]">
                Building a smarter learning future.
              </p>
              <span className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--accent-text)] transition-all group-hover:gap-1.5">
                About <ArrowRight className="h-3 w-3" />
              </span>
            </div>
          </div>
        </button>

        {/* Compact sync & version row */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-1 pt-2.5 text-[10.5px] text-[var(--text-muted)]">
          <div className="flex min-w-0 items-center gap-1.5">
            {!isOnline || syncStatus.status === 'offline' ? (
              <CloudOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : syncStatus.status === 'error' ? (
              <CloudOff className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
            ) : (
              <Cloud
                className={`h-3.5 w-3.5 shrink-0 ${
                  syncStatus.status === 'syncing'
                    ? 'text-[var(--accent-primary)]'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
            )}
            <span className="truncate">
              {syncStatus.status === 'syncing'
                ? 'Syncing...'
                : isLocalOnlyUser
                ? `v${NEURAL_CONFIG.version} · Local`
                : !isOnline || syncStatus.status === 'offline'
                ? `Offline${syncStatus.pendingCount > 0 ? ` (${syncStatus.pendingCount})` : ''}`
                : syncStatus.status === 'error'
                ? 'Sync issue'
                : `v${NEURAL_CONFIG.version} · Synced`}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void cloudSync.syncNow()}
              title="Sync now"
              aria-label="Sync now"
              className="rounded-md p-1.5 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncStatus.status === 'syncing' ? 'animate-spin' : ''}`}
              />
            </button>
            {authUser && (
              <button
                type="button"
                onClick={handleLogout}
                title={isLocalOnlyUser ? 'Sign In' : 'Sign Out'}
                aria-label={isLocalOnlyUser ? 'Sign In' : 'Sign Out'}
                className="rounded-md p-1.5 hover:bg-[var(--bg-elevated)] hover:text-rose-600 dark:hover:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden h-full shrink-0 md:flex">{renderContent(false)}</div>

      {mobileNavOpen && (
        <div
          className="sf-backdrop-in fixed inset-0 z-50 flex bg-slate-900/45 md:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <div className="sf-drawer-in h-full" onClick={(e) => e.stopPropagation()}>
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
