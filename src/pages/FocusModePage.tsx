import { useEffect, useState } from 'react';
import { Coffee, Headphones, Pause, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import type { DashboardSummary, Topic } from '@shared/types';
import { formatMinutesReadable } from '@shared/dateUtils';
import { sharedBinauralEngine } from '@/audio/binaural45Hz';
import { Card, formatSecondsClock } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

export function FocusModePage() {
  const {
    activeTimer,
    setActiveTimer,
    setExpiredModalOpen,
    settings,
    dataVersion,
    bumpDataVersion,
    pushToast,
  } = useAppStore();

  const [topics, setTopics] = useState<Topic[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<number | ''>('');
  const [customDuration, setCustomDuration] = useState(settings?.pomodoroFocusMinutes ?? 25);

  // Audio strictly OFF by default
  const [audioPlaying, setAudioPlaying] = useState(sharedBinauralEngine.isPlaying);
  const [audioMuted, setAudioMuted] = useState(sharedBinauralEngine.isMuted);
  const [volume, setVolume] = useState(sharedBinauralEngine.volume);
  const [audioSessionStart, setAudioSessionStart] = useState<number | null>(null);

  useEffect(() => {
    void window.studyforge.listTopics({ status: 'pending' }).then(setTopics);
    void window.studyforge.getDashboardSummary().then(setSummary);
  }, [dataVersion]);

  const toggleAudio = () => {
    if (audioPlaying) {
      sharedBinauralEngine.pause();
      setAudioPlaying(false);
      if (audioSessionStart && (!activeTimer || activeTimer.status !== 'running')) {
        const elapsed = Math.round((Date.now() - audioSessionStart) / 1000);
        if (elapsed >= 15) {
          void window.studyforge.logFocusAudioSession(elapsed, activeTimer?.topicId ?? null);
          bumpDataVersion();
        }
      }
      setAudioSessionStart(null);
    } else {
      sharedBinauralEngine.start();
      setAudioPlaying(true);
      setAudioSessionStart(Date.now());
    }
  };

  const toggleMute = () => {
    const next = !audioMuted;
    sharedBinauralEngine.setMuted(next);
    setAudioMuted(next);
  };

  const handleVolumeChange = (val: number) => {
    sharedBinauralEngine.setVolume(val);
    setVolume(val);
    setAudioMuted(sharedBinauralEngine.isMuted);
  };

  const handleStartFocusTimer = async (mode: 'topic' | 'pomodoro', overrideMins?: number) => {
    const topicId = selectedTopicId ? Number(selectedTopicId) : null;
    const mins =
      overrideMins ??
      (mode === 'pomodoro'
        ? settings?.pomodoroFocusMinutes ?? 25
        : Math.max(1, customDuration));
    const state = await window.studyforge.startTimer({ topicId, mode, durationMinutes: mins });
    setActiveTimer(state);
    bumpDataVersion();
    pushToast('info', `Started ${mins}m ${mode === 'pomodoro' ? 'Pomodoro' : 'focus'} session.`);
  };

  const toggleTimerPause = async () => {
    if (!activeTimer) return;
    const next =
      activeTimer.status === 'running'
        ? await window.studyforge.pauseTimer()
        : await window.studyforge.resumeTimer();
    setActiveTimer(next);
  };

  const stopTimer = async () => {
    const next = await window.studyforge.stopTimer();
    setActiveTimer(next);
    bumpDataVersion();
  };

  const hasTimer = activeTimer && activeTimer.status !== 'idle';
  const progressPct =
    hasTimer && activeTimer.plannedSeconds > 0
      ? Math.min(
          100,
          Math.round(
            ((activeTimer.plannedSeconds - activeTimer.remainingSeconds) /
              activeTimer.plannedSeconds) *
              100
          )
        )
      : 0;

  const r = 98;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ - (progressPct / 100) * circ;

  return (
    <div className="animate-neural-fade-up mx-auto flex max-w-3xl flex-col items-center space-y-6 py-2 pb-6">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7657D9]/35 bg-[#7657D9]/12 px-3 py-1 text-[11px] font-medium text-[#8E72F5]">
          Focus Room · Distraction-Free Sanctuary
        </span>
        <h1 className="mt-3 text-2xl font-semibold text-[var(--text-primary)]">
          {hasTimer ? activeTimer.topicTitle : 'Deep Focus Session'}
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {hasTimer
            ? `${activeTimer.subjectName} · ${
                activeTimer.mode === 'pomodoro'
                  ? `Pomodoro (${activeTimer.pomodoroPhase.replace('_', ' ')})`
                  : 'Custom Focus Countdown'
              }`
            : 'Choose a preset Pomodoro, short/long break, or custom countdown below'}
        </p>
      </div>

      {/* Main Circular Countdown Card */}
      <Card className="flex w-full flex-col items-center p-8 text-center">
        <div className="relative flex h-56 w-56 items-center justify-center">
          <svg className="h-56 w-56 -rotate-90" viewBox="0 0 224 224">
            <circle cx="112" cy="112" r={r} stroke="var(--bg-elevated)" strokeWidth="10" fill="none" />
            <circle
              cx="112"
              cy="112"
              r={r}
              stroke="url(#neural-focus-grad)"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circ}
              strokeDashoffset={hasTimer ? dashOffset : 0}
              style={{ transition: 'stroke-dashoffset 0.5s ease' }}
            />
            <defs>
              <linearGradient id="neural-focus-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#7657D9" />
                <stop offset="100%" stopColor="#7397E8" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="font-mono-timer text-4xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-5xl">
              {hasTimer
                ? formatSecondsClock(activeTimer.remainingSeconds)
                : `${String(customDuration).padStart(2, '0')}:00`}
            </div>
            {hasTimer && (
              <span className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                Elapsed: {Math.floor(activeTimer.elapsedSeconds / 60)}m
              </span>
            )}
          </div>
        </div>

        {/* Daily Focus Stat Strip */}
        {summary && (
          <div className="mt-5 flex flex-wrap justify-center gap-3 text-xs">
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1 text-[var(--text-secondary)] tabular-nums">
              Today: <strong>{formatMinutesReadable(summary.totalStudyMinutesToday)}</strong> /{' '}
              {formatMinutesReadable(summary.dailyGoalMinutes)}
            </span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1 text-[var(--text-secondary)] tabular-nums">
              Streak: <strong>{summary.currentStreak}d</strong>
            </span>
          </div>
        )}

        {hasTimer ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {activeTimer.status === 'expired' ? (
              <button
                onClick={() => setExpiredModalOpen(true)}
                className="rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110"
              >
                Open Completion / Extension Prompt
              </button>
            ) : (
              <button
                onClick={toggleTimerPause}
                className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-6 py-2.5 text-sm font-semibold text-white hover:brightness-110"
              >
                {activeTimer.status === 'running' ? (
                  <>
                    <Pause className="h-4 w-4" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" /> Resume
                  </>
                )}
              </button>
            )}
            <button
              onClick={stopTimer}
              className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-400"
            >
              <Square className="h-4 w-4" /> Reset / Stop
            </button>
          </div>
        ) : (
          <div className="mt-6 w-full space-y-4">
            {/* Presets: Focus / Short Break / Long Break */}
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setCustomDuration(settings?.pomodoroFocusMinutes ?? 25)}
                className="rounded-full border border-[#7657D9]/40 bg-[#7657D9]/15 px-3.5 py-1.5 text-xs font-medium text-[#8E72F5]"
              >
                Pomodoro ({settings?.pomodoroFocusMinutes ?? 25}m)
              </button>
              <button
                type="button"
                onClick={() => setCustomDuration(settings?.pomodoroShortBreakMinutes ?? 5)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[#7397E8]"
              >
                <Coffee className="h-3.5 w-3.5" /> Short Break (
                {settings?.pomodoroShortBreakMinutes ?? 5}m)
              </button>
              <button
                type="button"
                onClick={() => setCustomDuration(settings?.pomodoroLongBreakMinutes ?? 15)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[#7397E8]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Long Break (
                {settings?.pomodoroLongBreakMinutes ?? 15}m)
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <select
                value={selectedTopicId}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : '';
                  setSelectedTopicId(val);
                  if (val) {
                    const t = topics.find((item) => item.id === val);
                    if (t) setCustomDuration(t.estimatedMinutes);
                  }
                }}
                className="neural-input w-72 rounded-xl px-3 py-2 text-xs"
              >
                <option value="">General Focus (no specific topic)</option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.subjectName} — {t.title} ({t.estimatedMinutes}m)
                  </option>
                ))}
              </select>
              <div className="neural-input flex items-center gap-1.5 rounded-xl px-3 py-1.5">
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={customDuration}
                  onChange={(e) => setCustomDuration(Math.max(1, Number(e.target.value)))}
                  className="w-14 bg-transparent text-center text-xs text-[var(--text-primary)] focus:outline-none"
                />
                <span className="text-xs text-[var(--text-muted)]">min</span>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={() => void handleStartFocusTimer('topic')}
                className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-6 py-2.5 text-xs font-semibold text-white hover:brightness-110"
              >
                <Play className="h-4 w-4" /> Start {customDuration}m Session
              </button>
              <button
                onClick={() => void handleStartFocusTimer('pomodoro')}
                className="rounded-full border border-[#7397E8]/40 bg-[#7397E8]/15 px-5 py-2.5 text-xs font-semibold text-[#7397E8] hover:bg-[#7397E8]/25"
              >
                Start Pomodoro
              </button>
            </div>
          </div>
        )}
      </Card>

      {/* Local 45Hz Binaural Audio Card */}
      <Card className="w-full p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#7397E8]/35 bg-[#7397E8]/12 text-[#7397E8]">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Optional 45Hz Binaural Audio (Local Synth)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                200Hz left / 245Hz right pure Web Audio synthesis · Off by default · Zero network
                calls
              </p>
              <p className="mt-1 text-[11px] font-medium text-amber-400">
                Wear stereo headphones for the 45Hz binaural beat effect.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleAudio}
              className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                audioPlaying
                  ? 'border border-[#7657D9]/45 bg-[#7657D9]/20 text-[var(--text-primary)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[#7657D9]'
              }`}
            >
              {audioPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {audioPlaying ? 'Pause 45Hz' : 'Play 45Hz'}
            </button>

            <button
              onClick={toggleMute}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              title={audioMuted ? 'Unmute' : 'Mute'}
            >
              {audioMuted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              className="w-24 accent-[#7657D9]"
              aria-label="45Hz audio volume"
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
