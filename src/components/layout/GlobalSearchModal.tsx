import { useEffect, useState } from 'react';
import { BookOpen, FileText, GraduationCap, Search, Tag, X } from 'lucide-react';
import type { GlobalSearchResult } from '@shared/types';
import { useAppStore } from '@/stores/useAppStore';

export function GlobalSearchModal() {
  const { searchOpen, setSearchOpen, setSection } = useAppStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult[]>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(!searchOpen);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, setSearchOpen]);

  useEffect(() => {
    if (!searchOpen) {
      setQuery('');
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      if (!query.trim()) {
        setResults([]);
        return;
      }
      void window.studyforge.globalSearch(query).then(setResults);
    }, 120);
    return () => clearTimeout(timer);
  }, [query, searchOpen]);

  if (!searchOpen) return null;

  const iconFor = (type: GlobalSearchResult['type']) => {
    switch (type) {
      case 'subject':
        return <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />;
      case 'topic':
        return <Tag className="h-4 w-4 text-sky-500" />;
      case 'exam':
        return <GraduationCap className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
      default:
        return <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    }
  };

  return (
    <div
      className="sf-backdrop-in fixed inset-0 z-50 flex items-start justify-center bg-slate-900/45 px-3 pt-14 backdrop-blur-[2px] md:pt-20"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="neural-card sf-modal-in w-full max-w-xl overflow-hidden rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--accent-primary)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subjects, topics, exams, or saved notes..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none"
          />
          <button
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
              Type to search across all subjects, topics, exams, and notes.
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
              No matches found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((item) => (
              <button
                key={`${item.type}-${item.id}`}
                onClick={() => {
                  setSection(item.section, item.subjectId ?? null);
                  setSearchOpen(false);
                }}
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-[var(--bg-elevated)]"
              >
                <div className="flex items-center gap-3">
                  {iconFor(item.type)}
                  <div>
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      {item.title}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">{item.subtitle}</div>
                  </div>
                </div>
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium uppercase text-[var(--text-muted)]">
                  {item.type}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
