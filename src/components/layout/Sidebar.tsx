import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  BrainCircuit,
  Calendar,
  CalendarRange,
  CheckSquare,
  ChevronDown,
  Cloud,
  CloudOff,
  FileText,
  GraduationCap,
  Headphones,
  Heart,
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
import { getSupabaseClient } from '@/services/supabaseClient';
import { useAppStore, type AppNavSection } from '@/stores/useAppStore';

const PRIMARY_NAV: Array<{
  id: AppNavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'subjects', label: 'My Learning', icon: BookOpen },
  { id: 'ai', label: 'AI Tutor', icon: Bot },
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
    pushToast,
  } = useAppStore();

  const isToolActive = STUDY_TOOLS_NAV.some((t) => t.id === activeSection);
  const [toolsExpanded, setToolsExpanded] = useState(isToolActive);
  const revisionBadge = overdueRevisionsCount + dueTodayRevisionsCount;

  const handleLogout = async () => {
    const client = getSupabaseClient();
    cloudSync.stop();
    if (client) {
      await client.auth.signOut();
    }
    pushToast('info', 'Signed out cleanly.');
  };

  const renderContent = (isMobileDrawer: boolean) => (
    <aside
      className="flex h-full w-64 flex-col border-r pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:w-[236px] md:pt-0 md:pb-0"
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
          className="flex items-center gap-2.5 text-left transition hover:opacity-90"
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
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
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
              className={`group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-medium transition-all ${
                active
                  ? 'bg-gradient-to-r from-[#7657D9]/24 via-[#7657D9]/14 to-[#7397E8]/10 text-[var(--text-primary)] shadow-[inset_0_0_0_1px_rgba(118,87,217,0.34)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-[18px] w-[18px] transition ${
                    active
                      ? 'text-[#8E72F5]'
                      : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                  }`}
                />
                <span>{item.label}</span>
              </span>
            </button>
          );
        })}

        {/* Collapsible Study Tools (preserves all existing specialized modules) */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setToolsExpanded((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold tracking-wider text-[var(--text-faint)] uppercase transition hover:text-[var(--text-secondary)]"
          >
            <span className="flex items-center gap-2">
              Study Tools
              {revisionBadge > 0 && !toolsExpanded && (
                <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-400 tabular-nums">
                  {revisionBadge}
                </span>
              )}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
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
                    className={`group flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[12.5px] font-medium transition ${
                      active
                        ? 'bg-[#7657D9]/15 text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 ${
                          active ? 'text-[#8E72F5]' : 'text-[var(--text-faint)] group-hover:text-[var(--text-secondary)]'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {isRevision && revisionBadge > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                          overdueRevisionsCount > 0
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-[#7397E8]/20 text-[#7397E8]'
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

      {/* Bottom section: Donate button + Rexify Studio About Card + Sync + Version */}
      <div className="space-y-3 px-3 pt-2 pb-3.5">
        <button
          type="button"
          onClick={() => setSection('donate')}
          className={`flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_8px_22px_-8px_rgba(118,87,217,0.7)] transition hover:brightness-110 active:scale-[0.99] ${
            activeSection === 'donate' ? 'ring-2 ring-[#7397E8]/60 ring-offset-2 ring-offset-[var(--bg-sidebar)]' : ''
          }`}
        >
          <span>Donate</span>
          <Heart className="h-3.5 w-3.5 fill-pink-300 text-pink-200" />
        </button>

        {/* Rexify Studio About Card */}
        <button
          type="button"
          onClick={() => setSection('about')}
          className={`group w-full rounded-2xl border p-3 text-left transition ${
            activeSection === 'about'
              ? 'border-[#7657D9]/45 bg-[#7657D9]/12'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#7657D9]/35'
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
              <span className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-[#8E72F5] group-hover:gap-1.5 transition-all">
                About <ArrowRight className="h-3 w-3" />
              </span>
            </div>
          </div>
        </button>

        {/* Compact sync & version row */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-1 pt-2.5 text-[10.5px] text-[var(--text-muted)]">
          <div className="flex min-w-0 items-center gap-1.5">
            {syncStatus.status === 'offline' ? (
              <CloudOff className="h-3 w-3 shrink-0 text-amber-400" />
            ) : syncStatus.status === 'error' ? (
              <CloudOff className="h-3 w-3 shrink-0 text-rose-400" />
            ) : (
              <Cloud
                className={`h-3 w-3 shrink-0 ${
                  syncStatus.status === 'syncing' ? 'text-[#8E72F5]' : 'text-emerald-400'
                }`}
              />
            )}
            <span className="truncate">
              {syncStatus.status === 'syncing'
                ? 'Syncing...'
                : syncStatus.status === 'offline'
                ? `Offline (${syncStatus.pendingCount})`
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
              className="rounded-md p-1 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <RefreshCw
                className={`h-3 w-3 ${syncStatus.status === 'syncing' ? 'animate-spin' : ''}`}
              />
            </button>
            {authUser && (
              <button
                type="button"
                onClick={handleLogout}
                title="Sign Out"
                aria-label="Sign Out"
                className="rounded-md p-1 hover:bg-[var(--bg-elevated)] hover:text-rose-400"
              >
                <LogOut className="h-3 w-3" />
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
          className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-xs md:hidden"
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
