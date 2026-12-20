import { useEffect, useState } from 'react';
import {
  FileText,
  Mic,
  MicOff,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AiConversation,
  AiMessage,
  ExplanationLanguage,
  SubjectWithStats,
  Topic,
  TopicNote,
} from '@shared/types';
import { Card, SimpleMarkdown } from '@/components/common/CommonUi';
import { NeuralMemoji } from '@/components/neural/NeuralMemoji';
import { NeuralOrb } from '@/components/neural/NeuralOrb';
import { useVoiceAssistant } from '@/hooks/useVoiceAssistant';
import { useAppStore } from '@/stores/useAppStore';
import { useUiPreferences } from '@/stores/useUiPreferences';

type TaskKind =
  | 'chat'
  | 'explain'
  | 'short_notes'
  | 'summarize'
  | 'daily_plan'
  | 'weak_subjects'
  | 'recommend_next'
  | 'analyze_history';

export function AiAssistantPage() {
  const { selectedSubjectId, settings, dataVersion, bumpDataVersion, pushToast } = useAppStore();
  const {
    memojiGender,
    memojiExpression,
    memojiBubble,
    aiOrbState,
    voiceAutoSpeak,
    setVoiceAutoSpeak,
    setMemojiState,
    setAiOrbState,
  } = useUiPreferences();

  const [tab, setTab] = useState<'assistant' | 'notes'>('assistant');
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | undefined>(undefined);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [notes, setNotes] = useState<TopicNote[]>([]);

  const [subjects, setSubjects] = useState<SubjectWithStats[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [subjectId, setSubjectId] = useState<number | ''>(selectedSubjectId ?? '');
  const [topicId, setTopicId] = useState<number | ''>('');
  const [language, setLanguage] = useState<ExplanationLanguage>(
    settings?.defaultLanguage ?? 'english'
  );
  const [taskKind, setTaskKind] = useState<TaskKind>('chat');
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    void window.studyforge.listAiConversations().then((list) => {
      setConversations(list);
      if (!activeConvId && list.length > 0) setActiveConvId(list[0].id);
    });
    void window.studyforge.listSubjects().then(setSubjects);
    void window.studyforge.listTopics().then(setTopics);
    void window.studyforge.listTopicNotes().then(setNotes);
  }, [dataVersion]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    void window.studyforge.listAiMessages(activeConvId).then(setMessages);
  }, [activeConvId]);

  const sendMessage = async (textToSend: string, kind: TaskKind) => {
    if (!textToSend.trim() || sending) return;
    setSending(true);
    setAiOrbState('thinking');
    setMemojiState('thinking', 'Thinking carefully...');
    try {
      const res = await window.studyforge.sendAiMessage({
        conversationId: activeConvId,
        message: textToSend.trim(),
        language,
        taskKind: kind,
        subjectId: subjectId ? Number(subjectId) : undefined,
        topicId: topicId ? Number(topicId) : undefined,
      });
      setActiveConvId(res.conversation.id);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setPrompt('');
      bumpDataVersion();
      setAiOrbState('responding');
      setMemojiState('encouraging', 'Hope that helps!');

      if (voiceAutoSpeak) {
        voice.speak(res.assistantMessage.content);
      } else {
        window.setTimeout(() => {
          setAiOrbState('idle');
          setMemojiState('happy', null);
        }, 2000);
      }
    } catch (err) {
      setAiOrbState('error');
      setMemojiState('surprised', 'Could not connect.');
      pushToast('error', err instanceof Error ? err.message : 'AI request failed');
      window.setTimeout(() => {
        setAiOrbState('idle');
        setMemojiState('happy', null);
      }, 2500);
    } finally {
      setSending(false);
    }
  };

  const voice = useVoiceAssistant({
    lang: language === 'hinglish' ? 'en-IN' : 'en-US',
    onFinalTranscript: (transcript) => {
      setPrompt(transcript);
      void sendMessage(transcript, taskKind);
    },
  });

  const filteredTopics = subjectId
    ? topics.filter((t) => t.subjectId === Number(subjectId))
    : topics;

  const quickActions: Array<{ kind: TaskKind; label: string; promptText: string }> = [
    {
      kind: 'explain',
      label: 'Explain Concept',
      promptText: topicId
        ? 'Explain this topic clearly from fundamentals with an intuitive example.'
        : 'Explain the selected subject concept simply with examples.',
    },
    {
      kind: 'short_notes',
      label: 'Short Notes',
      promptText: 'Generate crisp, exam-ready bulleted short notes and key formulas/definitions.',
    },
    {
      kind: 'summarize',
      label: 'Summarize Chapter',
      promptText: 'Summarize this chapter into core takeaways, key terms, and common mistakes.',
    },
    {
      kind: 'daily_plan',
      label: 'Daily Study Plan',
      promptText:
        'Build a realistic study plan for today based on my pending topics, deadlines, and overdue revisions.',
    },
    {
      kind: 'weak_subjects',
      label: 'Weak Subjects',
      promptText:
        'Identify my weakest subjects and overdue areas from my study context, and tell me how to fix them.',
    },
    {
      kind: 'recommend_next',
      label: 'What Next?',
      promptText:
        'Recommend the single highest-impact topic or revision I should study right now and why.',
    },
    {
      kind: 'analyze_history',
      label: 'Analyze History',
      promptText:
        'Analyze my study history, quiz accuracy, and revision performance with actionable advice.',
    },
  ];

  return (
    <div className="animate-neural-fade-up flex h-full flex-col space-y-4 pb-2">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">STUDYFORGE AI Tutor</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Context-aware study mentor with voice &amp; animated orb · English &amp; Hinglish
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setVoiceAutoSpeak(!voiceAutoSpeak)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              voiceAutoSpeak
                ? 'border-[#7397E8]/45 bg-[#7397E8]/15 text-[#7397E8]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)]'
            }`}
            title="Toggle automatic text-to-speech replies"
          >
            {voiceAutoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {voiceAutoSpeak ? 'Voice On' : 'Voice Off'}
          </button>

          <div className="flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5 text-xs">
            <button
              onClick={() => setLanguage('english')}
              className={`rounded-full px-3 py-1 font-medium transition ${
                language === 'english' ? 'bg-[#7657D9] text-white' : 'text-[var(--text-muted)]'
              }`}
            >
              English
            </button>
            <button
              onClick={() => setLanguage('hinglish')}
              className={`rounded-full px-3 py-1 font-medium transition ${
                language === 'hinglish' ? 'bg-[#7657D9] text-white' : 'text-[var(--text-muted)]'
              }`}
            >
              Hinglish
            </button>
          </div>

          <div className="flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5 text-xs">
            <button
              onClick={() => setTab('assistant')}
              className={`rounded-full px-3 py-1 font-medium transition ${
                tab === 'assistant'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Chat
            </button>
            <button
              onClick={() => setTab('notes')}
              className={`rounded-full px-3 py-1 font-medium transition ${
                tab === 'notes'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Saved ({notes.length})
            </button>
          </div>
        </div>
      </div>

      {tab === 'notes' ? (
        <div className="grid grid-cols-1 gap-4 overflow-y-auto pr-1 md:grid-cols-2">
          {notes.length === 0 ? (
            <Card className="col-span-full text-center text-xs text-[var(--text-muted)]">
              No saved notes yet. Use &ldquo;Short Notes&rdquo;, &ldquo;Summarize Chapter&rdquo;, or
              &ldquo;Explain Concept&rdquo; with a subject/topic selected to archive notes
              automatically.
            </Card>
          ) : (
            notes.map((n) => (
              <Card key={n.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#8E72F5]" />
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {n.title}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {n.language.toUpperCase()} · {n.createdAt.slice(0, 10)}
                      </p>
                    </div>
                    <button
                      onClick={async () => {
                        await window.studyforge.deleteTopicNote(n.id);
                        bumpDataVersion();
                      }}
                      className="text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 max-h-64 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                    <SimpleMarkdown content={n.content} />
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Panel: Companion + Threads + Context */}
          <Card className="flex flex-col space-y-4 overflow-y-auto p-4 lg:col-span-4">
            {/* Compact Memoji & Orb Visualizer */}
            <div className="flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-3">
              <NeuralMemoji
                gender={memojiGender}
                expression={memojiExpression}
                orbState={aiOrbState}
                size={122}
                bubble={memojiBubble}
              />
              <span className="mt-1 text-[10.5px] font-medium text-[var(--text-muted)] capitalize">
                State: {aiOrbState}
              </span>
            </div>

            <button
              onClick={() => {
                setActiveConvId(undefined);
                setMessages([]);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#7657D9]/40 bg-[#7657D9]/15 py-2 text-xs font-semibold text-[#8E72F5] hover:bg-[#7657D9]/25"
            >
              <Plus className="h-3.5 w-3.5" /> New Study Thread
            </button>

            <div className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
              <div className="text-[11px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
                Optional Topic Focus
              </div>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value ? Number(e.target.value) : '');
                  setTopicId('');
                }}
                className="neural-input w-full rounded-xl px-2.5 py-2 text-xs"
              >
                <option value="">All Subjects (Global Context)</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value ? Number(e.target.value) : '')}
                className="neural-input w-full rounded-xl px-2.5 py-2 text-xs"
              >
                <option value="">All Topics</option>
                {filteredTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
                Recent Threads
              </div>
              {conversations.length === 0 ? (
                <p className="text-xs text-[var(--text-faint)]">No conversations yet.</p>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => setActiveConvId(c.id)}
                    className={`flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                      activeConvId === c.id
                        ? 'bg-[#7657D9]/18 font-medium text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <span className="truncate">{c.title}</span>
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        await window.studyforge.deleteAiConversation(c.id);
                        if (activeConvId === c.id) setActiveConvId(undefined);
                        bumpDataVersion();
                      }}
                      className="ml-2 text-[var(--text-faint)] hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Right Panel: Chat & Quick Actions */}
          <Card className="flex min-h-0 flex-col p-4 lg:col-span-8">
            <div className="mb-3 flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
              {quickActions.map((qa) => (
                <button
                  key={qa.kind}
                  disabled={sending}
                  onClick={() => {
                    setTaskKind(qa.kind);
                    void sendMessage(qa.promptText, qa.kind);
                  }}
                  className="flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-medium text-[#8E72F5] transition hover:border-[#7657D9] disabled:opacity-40"
                >
                  <Sparkles className="h-3 w-3" />
                  {qa.label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                  <NeuralOrb state={aiOrbState} size={110} showLabel />
                  <p className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
                    Ask STUDYFORGE anything
                  </p>
                  <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">
                    Use voice or text in English or Hinglish. Your existing encrypted API key in
                    Settings powers every response securely.
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-2xl p-3.5 ${
                      m.role === 'user'
                        ? 'ml-8 border border-[#7397E8]/35 bg-[#7397E8]/12 text-sm text-[var(--text-primary)]'
                        : 'mr-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      <span>{m.role === 'user' ? 'You' : `STUDYFORGE AI (${m.language})`}</span>
                      {m.role === 'assistant' && voice.isSynthesisSupported && (
                        <button
                          type="button"
                          onClick={() =>
                            voice.isSpeaking ? voice.stopSpeaking() : voice.speak(m.content)
                          }
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[#7397E8] hover:bg-[var(--bg-elevated)]"
                        >
                          {voice.isSpeaking ? (
                            <>
                              <Square className="h-2.5 w-2.5" /> Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-2.5 w-2.5" /> Speak
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    {m.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    ) : (
                      <SimpleMarkdown content={m.content} />
                    )}
                  </div>
                ))
              )}

              {sending && (
                <div className="mr-6 flex items-center gap-3 rounded-2xl border border-[#7657D9]/30 bg-[var(--bg-surface)] p-3.5 text-xs text-[#8E72F5]">
                  <NeuralOrb state="thinking" size={32} />
                  <span>Thinking with your study context...</span>
                </div>
              )}
            </div>

            {(voice.interimTranscript || voice.voiceError) && (
              <p
                className={`mt-2 text-xs ${
                  voice.voiceError ? 'text-rose-400' : 'text-[#7397E8]'
                }`}
              >
                {voice.voiceError ?? `Listening: "${voice.interimTranscript}"`}
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(prompt, taskKind);
              }}
              className="mt-3 flex items-center gap-2 border-t border-[var(--border-subtle)] pt-3"
            >
              <button
                type="button"
                onClick={() =>
                  voice.isListening ? voice.stopListening() : voice.startListening()
                }
                title={voice.isListening ? 'Stop voice input' : 'Start voice input'}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition ${
                  voice.isListening
                    ? 'border-[#7397E8] bg-[#7397E8]/25 text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[#7657D9]'
                }`}
              >
                {voice.isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>

              {voice.isSpeaking && (
                <button
                  type="button"
                  onClick={voice.stopSpeaking}
                  className="flex h-10 shrink-0 items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/15 px-3 text-xs font-medium text-rose-400"
                >
                  <Square className="h-3.5 w-3.5" /> Stop
                </button>
              )}

              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={`Ask in ${language === 'hinglish' ? 'Hinglish' : 'English'}...`}
                className="neural-input flex-1 rounded-full px-4 py-2.5 text-sm"
              />

              <button
                type="submit"
                disabled={sending || !prompt.trim()}
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" /> Send
              </button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
