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
        return <BookOpen className="h-4 w-4 text-[#A78BFA]" />;
      case 'topic':
        return <Tag className="h-4 w-4 text-[#60A5FA]" />;
      case 'exam':
        return <GraduationCap className="h-4 w-4 text-amber-400" />;
      default:
        return <FileText className="h-4 w-4 text-emerald-400" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-3 pt-14 backdrop-blur-xs md:pt-20"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[#2C3349] bg-[#131620] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#23293B] px-4 py-3">
          <Search className="h-4 w-4 text-[#8C95AD]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subjects, topics, exams, or saved notes..."
            className="w-full bg-transparent text-sm text-white placeholder-[#6D768E] focus:outline-none"
          />
          <button
            onClick={() => setSearchOpen(false)}
            className="rounded p-1 text-[#7D869E] hover:bg-[#1E2436] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="px-4 py-8 text-center text-xs text-[#79829B]">
              Type to search across all subjects, topics, exams, and notes.
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#79829B]">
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
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition hover:bg-[#1B2030]"
              >
                <div className="flex items-center gap-3">
                  {iconFor(item.type)}
                  <div>
                    <div className="text-sm font-medium text-white">{item.title}</div>
                    <div className="text-xs text-[#838CA5]">{item.subtitle}</div>
                  </div>
                </div>
                <span className="rounded border border-[#293044] bg-[#10131C] px-2 py-0.5 text-[10px] uppercase text-[#8892AA]">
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
