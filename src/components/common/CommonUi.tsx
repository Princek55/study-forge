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
      className={`neural-card rounded-2xl p-5 ${className}`}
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
    purple: 'text-[#8E72F5] bg-[#7657D9]/15 border-[#7657D9]/25',
    blue: 'text-[#7397E8] bg-[#7397E8]/15 border-[#7397E8]/25',
    emerald: 'text-emerald-500 bg-emerald-500/12 border-emerald-500/25',
    amber: 'text-amber-500 bg-amber-500/12 border-amber-500/25',
    rose: 'text-rose-500 bg-rose-500/12 border-rose-500/25',
  };

  return (
    <Card className="p-4 hover:border-[var(--border-strong)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-wide text-[var(--text-muted)] uppercase">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
            {value}
          </p>
          {sublabel && (
            <p className="mt-1 truncate text-xs text-[var(--text-muted)]">{sublabel}</p>
          )}
        </div>
        {icon && (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${accentStyles[accent]}`}
          >
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}

export function ProgressBar({
  percent,
  color = '#7657D9',
  heightClass = 'h-2',
}: {
  percent: number;
  color?: string;
  heightClass?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-[var(--bg-elevated)] ${heightClass}`}
    >
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${clamped}%`, backgroundColor: color }}
      />
    </div>
  );
}

export function PriorityBadge({ priority }: { priority: TopicPriority }) {
  const map: Record<TopicPriority, string> = {
    critical: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    high: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    medium: 'bg-[#7397E8]/15 text-[#7397E8] border-[#7397E8]/30',
    low: 'bg-slate-500/15 text-[var(--text-muted)] border-slate-500/25',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${map[priority]}`}
    >
      {priority}
    </span>
  );
}

export function StatusBadge({
  status,
  isOverdue,
}: {
  status: TopicStatus;
  isOverdue?: boolean;
}) {
  if (isOverdue && status !== 'completed') {
    return (
      <span className="inline-flex items-center rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-400">
        Overdue
      </span>
    );
  }
  const map: Record<TopicStatus, { label: string; cls: string }> = {
    completed: {
      label: 'Completed',
      cls: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
    },
    in_progress: {
      label: 'In Progress',
      cls: 'border-[#7657D9]/35 bg-[#7657D9]/15 text-[#8E72F5]',
    },
    pending: {
      label: 'Pending',
      cls: 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]',
    },
  };
  const info = map[status];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${info.cls}`}
    >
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
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#7657D9]/15 text-[#8E72F5]">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1.5" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={i} className="pt-2 text-sm font-semibold text-[#8E72F5]">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={i} className="pt-2 text-base font-semibold text-[var(--text-primary)]">
              {trimmed.slice(3)}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={i} className="pt-2 text-lg font-semibold text-[var(--text-primary)]">
              {trimmed.slice(2)}
            </h2>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="flex gap-2 pl-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7657D9]" />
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
        <strong key={idx} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-xs text-[#7397E8]"
        >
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
