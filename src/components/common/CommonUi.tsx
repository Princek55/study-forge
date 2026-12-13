import React from 'react';
import type { TopicPriority, TopicStatus } from '@shared/types';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-[#252B3D] bg-[#131620] p-5 shadow-sm transition-colors ${className}`}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  accent = 'purple',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  accent?: 'purple' | 'blue' | 'emerald' | 'amber' | 'rose';
}) {
  const accentStyles: Record<string, string> = {
    purple: 'text-[#A78BFA] bg-[#7C5CFC]/12 border-[#7C5CFC]/25',
    blue: 'text-[#60A5FA] bg-[#3B82F6]/12 border-[#3B82F6]/25',
    emerald: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/25',
    amber: 'text-amber-400 bg-amber-500/12 border-amber-500/25',
    rose: 'text-rose-400 bg-rose-500/12 border-rose-500/25',
  };

  return (
    <Card className="p-4 hover:border-[#323A52]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#8C95AD] uppercase">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#F3F5FA] tabular-nums">
            {value}
          </p>
          {sublabel && <p className="mt-1 text-xs text-[#7E879F]">{sublabel}</p>}
        </div>
        {icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${accentStyles[accent]}`}>
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}

export function ProgressBar({
  percent,
  color = '#7C5CFC',
  heightClass = 'h-2',
}: {
  percent: number;
  color?: string;
  heightClass?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className={`w-full overflow-hidden rounded-full bg-[#1E2333] ${heightClass}`}>
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${clamped}%`, backgroundColor: color }}
      />
    </div>
  );
}

export function PriorityBadge({ priority }: { priority: TopicPriority }) {
  const map: Record<TopicPriority, string> = {
    critical: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    high: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    medium: 'bg-[#3B82F6]/15 text-[#93C5FD] border-[#3B82F6]/30',
    low: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  };
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${map[priority]}`}>
      {priority}
    </span>
  );
}

export function StatusBadge({ status, isOverdue }: { status: TopicStatus; isOverdue?: boolean }) {
  if (isOverdue && status !== 'completed') {
    return (
      <span className="inline-flex items-center rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300">
        Overdue
      </span>
    );
  }
  const map: Record<TopicStatus, { label: string; cls: string }> = {
    completed: { label: 'Completed', cls: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300' },
    in_progress: { label: 'In Progress', cls: 'border-[#8B5CF6]/35 bg-[#8B5CF6]/15 text-[#C4B5FD]' },
    pending: { label: 'Pending', cls: 'border-[#2D354B] bg-[#1A1E2B] text-[#9BA3B8]' },
  };
  const info = map[status];
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${info.cls}`}>
      {info.label}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#272D40] bg-[#11141D] px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#1A1E2B] text-[#8B5CF6]">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#E6E8F0]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[#7E879F]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-[#D7DCE8]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1.5" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={i} className="pt-2 text-sm font-semibold text-[#C4B5FD]">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={i} className="pt-2 text-base font-semibold text-white">
              {trimmed.slice(3)}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={i} className="pt-2 text-lg font-semibold text-white">
              {trimmed.slice(2)}
            </h2>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="flex gap-2 pl-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C5CFC]" />
              <span>{renderInlineBold(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="rounded bg-[#1E2436] px-1.5 py-0.5 font-mono text-xs text-[#93C5FD]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export function formatSecondsClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
