import React from 'react';
import {
  BarChart3,
  BookOpen,
  Bot,
  BrainCircuit,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  Flame,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  RotateCcw,
  Search,
  Settings,
} from 'lucide-react';
import type { NavSection } from '@shared/types';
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
    overdueRevisionsCount,
    dueTodayRevisionsCount,
  } = useAppStore();

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-[#23293B] bg-[#10131C]">
      {/* Brand header */}
      <div className="flex items-center gap-2.5 border-b border-[#23293B] px-4 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#7C5CFC]/40 bg-[#7C5CFC]/15 text-[#A78BFA]">
          <Flame className="h-4 w-4" />
        </div>
        <div>
          <div className="text-sm font-bold tracking-wider text-white">STUDYFORGE</div>
          <div className="text-[11px] text-[#7B849C]">Personal Study OS</div>
        </div>
      </div>

      {/* Global Search trigger */}
      <div className="px-3 pt-3 pb-2">
        <button
          onClick={() => setSearchOpen(true)}
          className="flex w-full items-center justify-between rounded-lg border border-[#242A3C] bg-[#161A27] px-3 py-2 text-xs text-[#8C95AD] transition hover:border-[#3A435E] hover:text-white"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            Search anything...
          </span>
          <kbd className="rounded border border-[#2B3348] bg-[#10131C] px-1.5 py-0.5 font-mono text-[10px] text-[#7D869E]">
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
              className={`group flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-medium transition ${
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
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                      : 'bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/35'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer date stamp */}
      <div className="border-t border-[#23293B] px-4 py-3 text-[11px] text-[#757E96]">
        <div className="flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5 text-[#60A5FA]" />
          <span>Offline-First · Local SQLite</span>
        </div>
      </div>
    </aside>
  );
}
