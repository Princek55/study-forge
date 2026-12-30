import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  History,
  MessageCircle,
  Mic,
  MicOff,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type { AiConversation, AiMessage, ExplanationLanguage } from '@shared/types';
import { SimpleMarkdown } from '@/components/common/CommonUi';
import { useVoiceAssistant } from '@/hooks/useVoiceAssistant';
import {
  loadLastChatConversationId,
  saveLastChatConversationId,
} from '@/services/offlineCache';
import { useAppStore } from '@/stores/useAppStore';
import { useUiPreferences } from '@/stores/useUiPreferences';

const QUICK_PROMPTS = [
  {
    label: 'Explain a topic',
    kind: 'explain' as const,
    text: 'Explain my most urgent pending topic clearly from fundamentals with a simple example.',
  },
  {
    label: 'Short notes',
    kind: 'short_notes' as const,
    text: 'Generate crisp, exam-ready bulleted short notes for my priority study topic.',
  },
  {
    label: 'Daily study plan',
    kind: 'daily_plan' as const,
    text: 'Create a realistic study plan for today based on my pending topics and overdue revisions.',
  },
  {
    label: 'What should I study next?',
    kind: 'recommend_next' as const,
    text: 'Recommend the single highest-impact topic or revision I should study right now and why.',
  },
];

export function FloatingChatbot() {
  const {
    chatOpen,
    setChatOpen,
    isOnline,
    settings,
    dataVersion,
    bumpDataVersion,
    pushToast,
  } = useAppStore();

  const {
    memojiGender,
    setMemojiGender,
    voiceAutoSpeak,
    setVoiceAutoSpeak,
  } = useUiPreferences();

  const [rendered, setRendered] = useState(chatOpen);
  const [closing, setClosing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(() =>
    loadLastChatConversationId()
  );
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [language, setLanguage] = useState<ExplanationLanguage>(
    settings?.defaultLanguage ?? 'english'
  );
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<number | null>(null);
  const [viewportStyle, setViewportStyle] = useState<{ height?: string; top?: string }>({});

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Sync default language from settings when loaded
  useEffect(() => {
    if (settings?.defaultLanguage) {
      setLanguage(settings.defaultLanguage);
    }
  }, [settings?.defaultLanguage]);

  // Smooth open/close transition lifecycle
  useEffect(() => {
    if (chatOpen) {
      setClosing(false);
      setRendered(true);
      return;
    }
    if (rendered) {
      setClosing(true);
      const timer = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
        setHistoryOpen(false);
      }, 200);
      return () => window.clearTimeout(timer);
    }
  }, [chatOpen, rendered]);

  // Handle Android soft keyboard using VisualViewport so input stays visible
  useEffect(() => {
    if (!rendered || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => {
      setViewportStyle({
        height: `${Math.round(vv.height)}px`,
        top: `${Math.round(vv.offsetTop)}px`,
      });
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [rendered]);

  // Load saved conversations from local SQLite
  useEffect(() => {
    if (!rendered) return;
    let active = true;
    void window.studyforge.listAiConversations().then((list) => {
      if (!active) return;
      setConversations(list);
      if (list.length === 0) {
        setActiveConvId(null);
        saveLastChatConversationId(null);
        return;
      }
      if (activeConvId && list.some((c) => c.id === activeConvId)) {
        return;
      }
      const nextId = list[0].id;
      setActiveConvId(nextId);
      saveLastChatConversationId(nextId);
    });
    return () => {
      active = false;
    };
  }, [rendered, dataVersion]);

  // Load messages for the active conversation
  useEffect(() => {
    if (!rendered || !activeConvId) {
      if (!activeConvId) setMessages([]);
      return;
    }
    let active = true;
    void window.studyforge.listAiMessages(activeConvId).then((list) => {
      if (active) setMessages(list);
    });
    return () => {
      active = false;
    };
  }, [rendered, activeConvId]);

  // Scroll smoothly to latest message when opened or updated
  useEffect(() => {
    if (!rendered) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [rendered, messages.length, sending]);

  const sendMessage = async (
    rawText: string,
    taskKind:
      | 'chat'
      | 'explain'
      | 'short_notes'
      | 'summarize'
      | 'daily_plan'
      | 'weak_subjects'
      | 'recommend_next'
      | 'analyze_history' = 'chat'
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    if (!isOnline) {
      pushToast(
        'info',
        'AI responses require an internet connection. Your draft and past chats remain saved.'
      );
      return;
    }

    setSending(true);
    try {
      const res = await window.studyforge.sendAiMessage({
        conversationId: activeConvId ?? undefined,
        message: trimmed,
        language,
        taskKind,
      });
      setActiveConvId(res.conversation.id);
      saveLastChatConversationId(res.conversation.id);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setDraft('');
      bumpDataVersion();

      if (voiceAutoSpeak) {
        const spoken = voice.speak(res.assistantMessage.content);
        if (spoken.ok) {
          setSpeakingMessageId(res.assistantMessage.id);
        } else if (spoken.error) {
          pushToast('info', spoken.error);
        }
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach AI assistant right now.';
      pushToast('error', message);
    } finally {
      setSending(false);
    }
  };

  const voice = useVoiceAssistant({
    lang: language === 'hinglish' ? 'en-IN' : 'en-US',
    onFinalTranscript: (transcript) => {
      setDraft(transcript);
      if (isOnline) {
        void sendMessage(transcript, 'chat');
      }
    },
  });

  useEffect(() => {
    if (!voice.isSpeaking) {
      setSpeakingMessageId(null);
    }
  }, [voice.isSpeaking]);

  const handleClose = () => {
    voice.stopSpeaking();
    voice.stopListening();
    setChatOpen(false);
  };

  const handleNewConversation = () => {
    setActiveConvId(null);
    saveLastChatConversationId(null);
    setMessages([]);
    setHistoryOpen(false);
    inputRef.current?.focus();
  };

  const handleSelectConversation = (id: number) => {
    setActiveConvId(id);
    saveLastChatConversationId(id);
    setHistoryOpen(false);
  };

  const handleDeleteConversation = async (id: number) => {
    await window.studyforge.deleteAiConversation(id);
    if (activeConvId === id) {
      setActiveConvId(null);
      saveLastChatConversationId(null);
      setMessages([]);
    }
    bumpDataVersion();
  };

  const handleSpeakToggle = (msg: AiMessage) => {
    if (voice.isSpeaking && speakingMessageId === msg.id) {
      voice.stopSpeaking();
      setSpeakingMessageId(null);
      return;
    }
    const res = voice.speak(msg.content);
    if (res.ok) {
      setSpeakingMessageId(msg.id);
    } else if (res.error) {
      pushToast('info', res.error);
    }
  };

  return (
    <>
      {/* Floating Chat Bubble Entry Point */}
      {!chatOpen && (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label="Open AI Study Chatbot"
          title="Open AI Study Assistant"
          className="sf-btn-primary fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex h-14 w-14 items-center justify-center rounded-full shadow-lg shadow-sky-600/30 md:right-6 md:bottom-6"
        >
          <MessageCircle className="h-6 w-6" />
          <span
            aria-hidden="true"
            className={`absolute right-0.5 bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-[var(--bg-card)] ${
              isOnline ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
        </button>
      )}

      {/* Full-Screen Chatbot Interface */}
      {rendered && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="STUDYFORGE AI Chatbot"
          style={viewportStyle}
          className={`fixed inset-x-0 top-0 z-50 flex h-[100dvh] w-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] ${
            closing ? 'sf-chat-close' : 'sf-chat-open'
          }`}
        >
          {/* Header */}
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 pt-[calc(0.6rem+env(safe-area-inset-top))] pb-2.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close chatbot"
                className="sf-btn-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
              >
                <ArrowLeft className="h-4.5 w-4.5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                    AI Study Assistant
                  </h2>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isOnline
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    {isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  Conversation history saved on your device
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMemojiGender(memojiGender === 'female' ? 'male' : 'female')}
                title="Switch AI voice gender"
                className="sf-btn-secondary hidden h-9 items-center rounded-full px-2.5 text-[11px] font-semibold capitalize sm:inline-flex"
              >
                {memojiGender} voice
              </button>

              <button
                type="button"
                onClick={() => setLanguage(language === 'english' ? 'hinglish' : 'english')}
                title="Toggle language"
                className="sf-btn-secondary flex h-10 items-center rounded-full px-2.5 text-[11px] font-semibold"
              >
                {language === 'english' ? 'EN' : 'HI'}
              </button>

              <button
                type="button"
                onClick={() => setVoiceAutoSpeak(!voiceAutoSpeak)}
                aria-label={voiceAutoSpeak ? 'Mute automatic replies' : 'Speak replies automatically'}
                title={voiceAutoSpeak ? 'Auto-speak on' : 'Auto-speak off'}
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition ${
                  voiceAutoSpeak
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                }`}
              >
                {voiceAutoSpeak ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                aria-label="Conversation history"
                title="Conversation history"
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition ${
                  historyOpen
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <History className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleNewConversation}
                aria-label="New conversation"
                title="New conversation"
                className="sf-btn-secondary flex h-10 w-10 items-center justify-center rounded-full"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Offline Notice Banner */}
          {!isOnline && (
            <div className="flex shrink-0 items-center gap-2.5 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>
                You&apos;re offline. New AI responses require an internet connection, and you can
                still read your saved chat history.
              </span>
            </div>
          )}

          {/* Body: Optional History Drawer + Messages */}
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            {historyOpen && (
              <>
                <div
                  className="sf-backdrop-in absolute inset-0 z-10 bg-slate-900/35 sm:hidden"
                  onClick={() => setHistoryOpen(false)}
                />
                <aside className="sf-drawer-in absolute inset-y-0 left-0 z-20 flex w-72 max-w-[82vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-lg sm:static sm:shadow-none">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Saved Conversations
                    </span>
                    <button
                      type="button"
                      onClick={() => setHistoryOpen(false)}
                      aria-label="Close history"
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
                    <button
                      type="button"
                      onClick={handleNewConversation}
                      className="sf-btn-primary mb-2 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" /> New Conversation
                    </button>

                    {conversations.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                        No conversations yet.
                      </p>
                    ) : (
                      conversations.map((c) => {
                        const active = c.id === activeConvId;
                        return (
                          <div
                            key={c.id}
                            onClick={() => handleSelectConversation(c.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                handleSelectConversation(c.id);
                              }
                            }}
                            className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition ${
                              active
                                ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                            }`}
                          >
                            <span className="truncate">{c.title}</span>
                            <button
                              type="button"
                              aria-label="Delete conversation"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteConversation(c.id);
                              }}
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </aside>
              </>
            )}

            {/* Chat Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
              <div className="mx-auto flex max-w-3xl flex-col gap-3">
                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center sm:py-16">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                      <Sparkles className="h-7 w-7" />
                    </div>
                    <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                      How can I help you study today?
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
                      Ask questions in English or Hinglish, request short notes, or plan your next
                      study session.
                    </p>

                    <div className="mt-6 grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
                      {QUICK_PROMPTS.map((q) => (
                        <button
                          key={q.label}
                          type="button"
                          disabled={sending || !isOnline}
                          onClick={() => void sendMessage(q.text, q.kind)}
                          className="sf-btn-secondary flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 py-2.5 text-left text-xs disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                          <span>{q.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isUser = m.role === 'user';
                    const isThisSpeaking = voice.isSpeaking && speakingMessageId === m.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm sm:max-w-[78%] ${
                            isUser
                              ? 'bg-[var(--accent-primary)] text-white dark:text-[#082f49]'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                          }`}
                        >
                          <div
                            className={`mb-1 flex items-center justify-between gap-3 text-[10px] font-semibold tracking-wide uppercase ${
                              isUser ? 'text-white/85 dark:text-[#082f49]/80' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            <span>{isUser ? 'You' : `Assistant · ${m.language}`}</span>
                            {!isUser && voice.isSynthesisSupported && (
                              <button
                                type="button"
                                onClick={() => handleSpeakToggle(m)}
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-elevated)]"
                              >
                                {isThisSpeaking ? (
                                  <>
                                    <Square className="h-2.5 w-2.5" /> Stop
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="h-3 w-3" /> Speak
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {isUser ? (
                            <p className="leading-relaxed whitespace-pre-wrap">{m.content}</p>
                          ) : (
                            <SimpleMarkdown content={m.content} />
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {sending && (
                  <div className="flex justify-start">
                    <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 text-xs text-[var(--text-muted)]">
                      <span className="flex items-center gap-1" aria-hidden="true">
                        <span className="sf-typing-dot h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
                        <span
                          className="sf-typing-dot h-2 w-2 rounded-full bg-[var(--accent-primary)]"
                          style={{ animationDelay: '0.16s' }}
                        />
                        <span
                          className="sf-typing-dot h-2 w-2 rounded-full bg-[var(--accent-primary)]"
                          style={{ animationDelay: '0.32s' }}
                        />
                      </span>
                      <span>Thinking...</span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            </div>
          </div>

          {/* Inline Voice Status / Error */}
          {(voice.interimTranscript || voice.voiceError) && (
            <div
              className={`shrink-0 border-t border-[var(--border-subtle)] px-4 py-1.5 text-center text-xs ${
                voice.voiceError
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/12 dark:text-rose-300'
                  : 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
              }`}
            >
              <div className="mx-auto flex max-w-3xl items-center justify-center gap-2">
                <span>
                  {voice.voiceError ?? `Listening: "${voice.interimTranscript}"`}
                </span>
                {voice.voiceError && (
                  <button
                    type="button"
                    onClick={voice.clearVoiceError}
                    className="underline opacity-80 hover:opacity-100"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Keyboard-Safe Bottom Message Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(draft, 'chat');
            }}
            className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5"
          >
            <div className="mx-auto flex max-w-3xl items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  voice.isListening ? voice.stopListening() : voice.startListening()
                }
                aria-label={voice.isListening ? 'Stop voice input' : 'Start voice input'}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition ${
                  voice.isListening
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]'
                }`}
              >
                {voice.isListening ? (
                  <MicOff className="h-4.5 w-4.5" />
                ) : (
                  <Mic className="h-4.5 w-4.5" />
                )}
              </button>

              {voice.isSpeaking && (
                <button
                  type="button"
                  onClick={() => {
                    voice.stopSpeaking();
                    setSpeakingMessageId(null);
                  }}
                  aria-label="Stop speaking"
                  className="flex h-11 shrink-0 items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  <Square className="h-3 w-3" /> Stop
                </button>
              )}

              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  isOnline
                    ? `Message in ${language === 'hinglish' ? 'Hinglish' : 'English'}...`
                    : 'Offline — draft saved locally until online'
                }
                className="neural-input min-h-[44px] flex-1 rounded-full px-4 py-2 text-sm"
              />

              <button
                type="submit"
                disabled={sending || !draft.trim() || !isOnline}
                aria-label="Send message"
                className="sf-btn-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              >
                <Send className="h-4.5 w-4.5" />
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
