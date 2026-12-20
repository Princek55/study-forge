import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BrainCircuit,
  FileText,
  Folder,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { TopicNote } from '@shared/types';
import { Card, EmptyState, SimpleMarkdown } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';
import { useUiPreferences, type LocalUserNote } from '@/stores/useUiPreferences';

export function NotesPage() {
  const { settings, dataVersion, bumpDataVersion, setSection, pushToast } = useAppStore();
  const {
    localNotes,
    addLocalNote,
    updateLocalNote,
    deleteLocalNote,
    setAiOrbState,
    setMemojiState,
  } = useUiPreferences();

  const [tab, setTab] = useState<'my_notes' | 'ai_archive'>('my_notes');
  const [aiNotes, setAiNotes] = useState<TopicNote[]>([]);
  const [search, setSearch] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [folderFilter, setFolderFilter] = useState<string>('All');
  const [aiBusy, setAiBusy] = useState(false);

  // Editor state
  const [draftTitle, setDraftTitle] = useState('');
  const [draftFolder, setDraftFolder] = useState('General');
  const [draftContent, setDraftContent] = useState('');
  const [aiOutput, setAiOutput] = useState<string | null>(null);

  useEffect(() => {
    void window.studyforge.listTopicNotes().then(setAiNotes);
  }, [dataVersion]);

  const activeNote: LocalUserNote | null = useMemo(
    () => localNotes.find((n) => n.id === activeNoteId) ?? null,
    [localNotes, activeNoteId]
  );

  useEffect(() => {
    if (activeNote) {
      setDraftTitle(activeNote.title);
      setDraftFolder(activeNote.folder);
      setDraftContent(activeNote.content);
      setAiOutput(null);
    }
  }, [activeNote]);

  const folders = useMemo(() => {
    const set = new Set<string>(['All', 'General']);
    for (const n of localNotes) {
      if (n.folder) set.add(n.folder);
    }
    return Array.from(set);
  }, [localNotes]);

  const filteredLocalNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return localNotes.filter((n) => {
      if (folderFilter !== 'All' && n.folder !== folderFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.folder.toLowerCase().includes(q)
      );
    });
  }, [localNotes, search, folderFilter]);

  const filteredAiNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return aiNotes;
    return aiNotes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (n.subjectName ?? '').toLowerCase().includes(q)
    );
  }, [aiNotes, search]);

  const handleCreateNote = () => {
    const created = addLocalNote({
      title: 'Untitled Note',
      content: '',
      folder: folderFilter === 'All' ? 'General' : folderFilter,
      tags: [],
    });
    setActiveNoteId(created.id);
    setDraftTitle(created.title);
    setDraftFolder(created.folder);
    setDraftContent('');
    setTab('my_notes');
    pushToast('success', 'Created new note.');
  };

  const handleSaveCurrent = () => {
    if (!activeNote) {
      const created = addLocalNote({
        title: draftTitle.trim() || 'Untitled Note',
        content: draftContent,
        folder: draftFolder.trim() || 'General',
        tags: [],
      });
      setActiveNoteId(created.id);
      pushToast('success', 'Note saved.');
      return;
    }
    updateLocalNote(activeNote.id, {
      title: draftTitle.trim() || 'Untitled Note',
      folder: draftFolder.trim() || 'General',
      content: draftContent,
    });
    pushToast('success', 'Note saved.');
  };

  const handleAiAction = async (kind: 'summarize' | 'short_notes' | 'explain') => {
    const text = draftContent.trim() || draftTitle.trim();
    if (!text) {
      pushToast('error', 'Write or select a note first.');
      return;
    }
    setAiBusy(true);
    setAiOrbState('thinking');
    setMemojiState('thinking', 'Processing your note...');
    try {
      const promptMap = {
        summarize: `Summarize these notes clearly with key takeaways and bullet points:\n\n${text}`,
        short_notes: `Turn this content into clean, exam-ready study material with definitions and key formulas:\n\n${text}`,
        explain: `Generate 5 quick study/quiz questions with answers from these notes:\n\n${text}`,
      };
      const res = await window.studyforge.sendAiMessage({
        message: promptMap[kind],
        language: settings?.defaultLanguage ?? 'english',
        taskKind: kind,
      });
      setAiOutput(res.assistantMessage.content);
      setAiOrbState('idle');
      setMemojiState('encouraging', 'Study material ready!');
      bumpDataVersion();
    } catch (err) {
      setAiOrbState('error');
      pushToast('error', err instanceof Error ? err.message : 'AI request failed');
      window.setTimeout(() => setAiOrbState('idle'), 2000);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="animate-neural-fade-up space-y-5 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Notes &amp; AI Tools</h1>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Create, organize &amp; search notes · Summarize, generate study material &amp; quizzes with AI
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSection('recall')}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[#7657D9]/50 hover:text-[var(--text-primary)]"
          >
            <BrainCircuit className="h-3.5 w-3.5 text-[#7397E8]" /> Active Recall Quiz
          </button>
          <button
            type="button"
            onClick={handleCreateNote}
            className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" /> New Note
          </button>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('my_notes')}
            className={`rounded-full px-4 py-1.5 font-medium transition ${
              tab === 'my_notes'
                ? 'bg-[#7657D9] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            My Notes ({localNotes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('ai_archive')}
            className={`rounded-full px-4 py-1.5 font-medium transition ${
              tab === 'ai_archive'
                ? 'bg-[#7657D9] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            AI Study Archive ({aiNotes.length})
          </button>
        </div>

        <div className="relative w-full max-w-xs">
          <Search className="absolute top-2.5 left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes..."
            className="neural-input w-full rounded-full py-2 pr-3 pl-9 text-xs"
          />
        </div>
      </div>

      {tab === 'ai_archive' ? (
        filteredAiNotes.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="No archived AI notes yet"
            description="Generate Short Notes, Summaries, or Explanations in AI Tutor to automatically archive them in your database."
            action={
              <button
                type="button"
                onClick={() => setSection('ai')}
                className="rounded-full bg-[#7657D9] px-4 py-2 text-xs font-semibold text-white"
              >
                Open AI Tutor
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredAiNotes.map((n) => (
              <Card key={n.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#8E72F5]" />
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {n.title}
                      </h3>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {n.subjectName ?? 'General'} · {n.language.toUpperCase()} ·{' '}
                      {n.createdAt.slice(0, 10)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await window.studyforge.deleteTopicNote(n.id);
                      bumpDataVersion();
                      pushToast('info', 'Archived note removed.');
                    }}
                    className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                    title="Delete note"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                  <SimpleMarkdown content={n.content} />
                </div>
              </Card>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Folders & Note List */}
          <Card className="space-y-3 p-4 lg:col-span-4">
            <div className="flex flex-wrap gap-1.5">
              {folders.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFolderFilter(f)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-medium transition ${
                    folderFilter === f
                      ? 'bg-[#7657D9]/20 text-[#8E72F5]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Folder className="h-3 w-3" /> {f}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {filteredLocalNotes.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  No notes found. Click &ldquo;New Note&rdquo; to begin.
                </p>
              ) : (
                filteredLocalNotes.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => setActiveNoteId(n.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setActiveNoteId(n.id);
                    }}
                    className={`flex cursor-pointer items-start justify-between gap-2 rounded-xl border p-3 transition ${
                      activeNoteId === n.id
                        ? 'border-[#7657D9]/55 bg-[#7657D9]/12'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {n.title}
                      </div>
                      <div className="mt-0.5 truncate text-[10.5px] text-[var(--text-muted)]">
                        {n.folder} · {n.updatedAt.slice(0, 10)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteLocalNote(n.id);
                        if (activeNoteId === n.id) {
                          setActiveNoteId(null);
                          setDraftTitle('');
                          setDraftContent('');
                        }
                        pushToast('info', 'Note deleted.');
                      }}
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Right: Editor & AI Tools */}
          <Card className="space-y-4 p-4 lg:col-span-8">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Note title..."
                className="neural-input rounded-xl px-3 py-2 text-sm font-medium sm:col-span-2"
              />
              <input
                value={draftFolder}
                onChange={(e) => setDraftFolder(e.target.value)}
                placeholder="Folder (e.g., DSA)"
                className="neural-input rounded-xl px-3 py-2 text-xs"
              />
            </div>

            <textarea
              rows={10}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              placeholder="Write your study notes, formulas, or ideas here..."
              className="neural-input w-full rounded-xl p-3.5 text-sm leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiAction('summarize')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#7657D9]/35 bg-[#7657D9]/12 px-3 py-1.5 text-[11px] font-medium text-[#8E72F5] hover:bg-[#7657D9]/22 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" /> AI Summarize
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiAction('short_notes')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#7397E8]/35 bg-[#7397E8]/12 px-3 py-1.5 text-[11px] font-medium text-[#7397E8] hover:bg-[#7397E8]/22 disabled:opacity-50"
                >
                  <BookOpen className="h-3 w-3" /> Study Material
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiAction('explain')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[#7657D9]/45 disabled:opacity-50"
                >
                  <BrainCircuit className="h-3 w-3" /> Generate Quiz Qs
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveCurrent}
                className="rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-5 py-2 text-xs font-semibold text-white hover:brightness-110"
              >
                Save Note
              </button>
            </div>

            {aiOutput && (
              <div className="rounded-xl border border-[#7657D9]/30 bg-[var(--bg-surface)] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8E72F5]">
                    <Sparkles className="h-3.5 w-3.5" /> AI Output
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftContent((prev) => `${prev}\n\n---\n\n${aiOutput}`);
                      pushToast('success', 'Appended AI output to note.');
                    }}
                    className="text-[11px] font-medium text-[#7397E8] hover:underline"
                  >
                    + Append to Note
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <SimpleMarkdown content={aiOutput} />
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
