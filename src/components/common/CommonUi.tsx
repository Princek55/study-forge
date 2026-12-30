import React from 'react';
import type { TopicPriority, TopicStatus } from '@shared/types';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`neural-card rounded-2xl p-5 ${className}`}>{children}</div>;
}

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  accent = 'sky',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  accent?: 'purple' | 'blue' | 'sky' | 'emerald' | 'amber' | 'rose';
}) {
  const accentStyles: Record<string, string> = {
    purple:
      'text-[var(--accent-text)] bg-[var(--accent-soft)] border-[var(--border-subtle)]',
    blue: 'text-[var(--accent-text)] bg-[var(--accent-soft)] border-[var(--border-subtle)]',
    sky: 'text-[var(--accent-text)] bg-[var(--accent-soft)] border-[var(--border-subtle)]',
    emerald:
      'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-500/15 dark:border-emerald-500/30',
    amber:
      'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-500/15 dark:border-amber-500/30',
    rose:
      'text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-500/15 dark:border-rose-500/30',
  };

  return (
    <Card className="p-4 hover:border-[var(--border-strong)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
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
  color = '#0284C7',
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
    critical:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    high:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    medium:
      'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--border-subtle)]',
    low: 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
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
      <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300">
        Overdue
      </span>
    );
  }
  const map: Record<TopicStatus, { label: string; cls: string }> = {
    completed: {
      label: 'Completed',
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    in_progress: {
      label: 'In Progress',
      cls: 'border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-text)]',
    },
    pending: {
      label: 'Pending',
      cls: 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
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
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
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
            <h4 key={i} className="pt-2 text-sm font-semibold text-[var(--accent-text)]">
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
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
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
          className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-xs text-[var(--accent-text)]"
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
