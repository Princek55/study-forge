import { useEffect, useState } from 'react';
import { Bot, FileText, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import type {
  AiConversation,
  AiMessage,
  ExplanationLanguage,
  SubjectWithStats,
  Topic,
  TopicNote,
} from '@shared/types';
import { Card, SimpleMarkdown } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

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

  const filteredTopics = subjectId
    ? topics.filter((t) => t.subjectId === Number(subjectId))
    : topics;

  const sendMessage = async (textToSend: string, kind: TaskKind) => {
    if (!textToSend.trim() || sending) return;
    setSending(true);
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
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'AI request failed');
    } finally {
      setSending(false);
    }
  };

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
      promptText: 'Build a realistic study plan for today based on my pending topics, deadlines, and overdue revisions.',
    },
    {
      kind: 'weak_subjects',
      label: 'Weak Subjects',
      promptText: 'Identify my weakest subjects and overdue areas from my study context, and tell me how to fix them.',
    },
    {
      kind: 'recommend_next',
      label: 'What Next?',
      promptText: 'Recommend the single highest-impact topic or revision I should study right now and why.',
    },
    {
      kind: 'analyze_history',
      label: 'Analyze History',
      promptText: 'Analyze my study history, quiz accuracy, and revision performance with actionable advice.',
    },
  ];

  return (
    <div className="flex h-full flex-col space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">AI Study Assistant</h1>
          <p className="text-xs text-[#8C95AD]">
            Context-aware study mentor supporting English &amp; Hinglish · Configure your API key in Settings
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[#252B3D] bg-[#131620] p-0.5 text-xs">
            <button
              onClick={() => setLanguage('english')}
              className={`rounded-md px-3 py-1 font-medium ${
                language === 'english' ? 'bg-[#7C5CFC] text-white' : 'text-[#8C95AD]'
              }`}
            >
              English
            </button>
            <button
              onClick={() => setLanguage('hinglish')}
              className={`rounded-md px-3 py-1 font-medium ${
                language === 'hinglish' ? 'bg-[#7C5CFC] text-white' : 'text-[#8C95AD]'
              }`}
            >
              Hinglish
            </button>
          </div>

          <div className="flex rounded-lg border border-[#252B3D] bg-[#131620] p-0.5 text-xs">
            <button
              onClick={() => setTab('assistant')}
              className={`rounded-md px-3 py-1 font-medium ${
                tab === 'assistant' ? 'bg-[#1F2538] text-white' : 'text-[#8C95AD]'
              }`}
            >
              Chat &amp; Mentor
            </button>
            <button
              onClick={() => setTab('notes')}
              className={`rounded-md px-3 py-1 font-medium ${
                tab === 'notes' ? 'bg-[#1F2538] text-white' : 'text-[#8C95AD]'
              }`}
            >
              Saved Notes ({notes.length})
            </button>
          </div>
        </div>
      </div>

      {tab === 'notes' ? (
        <div className="grid grid-cols-1 gap-4 overflow-y-auto pr-1 md:grid-cols-2">
          {notes.length === 0 ? (
            <Card className="col-span-full text-center text-xs text-[#7E879F]">
              No saved notes yet. Use &ldquo;Short Notes&rdquo;, &ldquo;Summarize Chapter&rdquo;, or &ldquo;Explain Concept&rdquo; with a subject/topic selected to archive notes automatically.
            </Card>
          ) : (
            notes.map((n) => (
              <Card key={n.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#A78BFA]" />
                        <h3 className="text-sm font-semibold text-white">{n.title}</h3>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#7E879F]">
                        {n.language.toUpperCase()} · {n.createdAt.slice(0, 10)}
                      </p>
                    </div>
                    <button
                      onClick={async () => {
                        await window.studyforge.deleteTopicNote(n.id);
                        bumpDataVersion();
                      }}
                      className="text-[#7E879F] hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-[#23293B] bg-[#0F121A] p-3">
                    <SimpleMarkdown content={n.content} />
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Conversations & Context */}
          <Card className="flex flex-col space-y-4 overflow-y-auto p-4 lg:col-span-4">
            <button
              onClick={() => {
                setActiveConvId(undefined);
                setMessages([]);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#7C5CFC]/40 bg-[#7C5CFC]/15 py-2 text-xs font-semibold text-[#C4B5FD] hover:bg-[#7C5CFC]/25"
            >
              <Plus className="h-3.5 w-3.5" /> New Study Thread
            </button>

            <div className="space-y-2 border-b border-[#23293B] pb-4">
              <div className="text-[11px] font-semibold tracking-wide text-[#8C95AD] uppercase">
                Optional Topic Focus
              </div>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value ? Number(e.target.value) : '');
                  setTopicId('');
                }}
                className="w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-2.5 py-1.5 text-xs text-white"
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
                className="w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-2.5 py-1.5 text-xs text-white"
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
              <div className="text-[11px] font-semibold tracking-wide text-[#8C95AD] uppercase">
                Recent Threads
              </div>
              {conversations.length === 0 ? (
                <p className="text-xs text-[#6E7790]">No conversations yet.</p>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => setActiveConvId(c.id)}
                    className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                      activeConvId === c.id
                        ? 'bg-[#1D2234] text-white'
                        : 'text-[#8C95AD] hover:bg-[#171B28]'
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
                      className="ml-2 text-[#6D768E] hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Right: Chat & Quick Actions */}
          <Card className="flex min-h-0 flex-col p-4 lg:col-span-8">
            <div className="mb-3 flex flex-wrap gap-1.5 border-b border-[#23293B] pb-3">
              {quickActions.map((qa) => (
                <button
                  key={qa.kind}
                  disabled={sending}
                  onClick={() => {
                    setTaskKind(qa.kind);
                    void sendMessage(qa.promptText, qa.kind);
                  }}
                  className="flex items-center gap-1 rounded-md border border-[#2B3348] bg-[#181D2B] px-2.5 py-1 text-[11px] font-medium text-[#C4B5FD] transition hover:border-[#7C5CFC] disabled:opacity-40"
                >
                  <Sparkles className="h-3 w-3" />
                  {qa.label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <Bot className="mb-2 h-8 w-8 text-[#7C5CFC]" />
                  <p className="text-sm font-medium text-white">Ask STUDYFORGE AI anything</p>
                  <p className="mt-1 max-w-md text-xs text-[#7E879F]">
                    Switch between English and Hinglish anytime, or click a quick action above to analyze your study history, identify weak subjects, or generate notes.
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3.5 ${
                      m.role === 'user'
                        ? 'ml-10 border border-[#3B82F6]/30 bg-[#3B82F6]/12 text-sm text-white'
                        : 'mr-6 border border-[#252B3D] bg-[#0F121A]'
                    }`}
                  >
                    <div className="mb-1 text-[10px] font-semibold tracking-wider text-[#8C95AD] uppercase">
                      {m.role === 'user' ? 'You' : `STUDYFORGE AI (${m.language})`}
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
                <div className="mr-6 rounded-xl border border-[#252B3D] bg-[#0F121A] p-3.5 text-xs text-[#A78BFA]">
                  Thinking with your study context...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(prompt, taskKind);
              }}
              className="mt-3 flex gap-2 border-t border-[#23293B] pt-3"
            >
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={`Ask in ${language === 'hinglish' ? 'Hinglish' : 'English'} (e.g., Explain deadlock with a real-life example)...`}
                className="flex-1 rounded-lg border border-[#2B3348] bg-[#0D1017] px-3.5 py-2.5 text-sm text-white focus:border-[#7C5CFC] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !prompt.trim()}
                className="flex items-center gap-1.5 rounded-lg bg-[#7C5CFC] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6D4AF0] disabled:opacity-40"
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
