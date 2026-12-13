import { useEffect, useState } from 'react';
import { Headphones, Pause, Play, Square, Volume2, VolumeX } from 'lucide-react';
import type { Topic } from '@shared/types';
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
  const [selectedTopicId, setSelectedTopicId] = useState<number | ''>('');
  const [customDuration, setCustomDuration] = useState(45);

  // Audio strictly OFF by default
  const [audioPlaying, setAudioPlaying] = useState(sharedBinauralEngine.isPlaying);
  const [audioMuted, setAudioMuted] = useState(sharedBinauralEngine.isMuted);
  const [volume, setVolume] = useState(sharedBinauralEngine.volume);
  const [audioSessionStart, setAudioSessionStart] = useState<number | null>(null);

  useEffect(() => {
    void window.studyforge.listTopics({ status: 'pending' }).then(setTopics);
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

  const handleStartFocusTimer = async (mode: 'topic' | 'pomodoro') => {
    const topicId = selectedTopicId ? Number(selectedTopicId) : null;
    const mins =
      mode === 'pomodoro'
        ? settings?.pomodoroFocusMinutes ?? 25
        : Math.max(1, customDuration);
    const state = await window.studyforge.startTimer({ topicId, mode, durationMinutes: mins });
    setActiveTimer(state);
    bumpDataVersion();
    pushToast('info', `Started ${mode === 'pomodoro' ? 'Pomodoro' : `${mins}m`} focus timer.`);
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

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center space-y-6 py-4">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7C5CFC]/35 bg-[#7C5CFC]/12 px-3 py-1 text-[11px] font-medium text-[#C4B5FD]">
          Focus Mode · Distraction-Free Workspace
        </span>
        <h1 className="mt-3 text-2xl font-semibold text-white">
          {hasTimer ? activeTimer.topicTitle : 'Deep Focus Session'}
        </h1>
        <p className="mt-1 text-xs text-[#8C95AD]">
          {hasTimer
            ? `${activeTimer.subjectName} · ${
                activeTimer.mode === 'pomodoro'
                  ? `Pomodoro (${activeTimer.pomodoroPhase.replace('_', ' ')})`
                  : 'Smart Study Countdown'
              }`
            : 'Select a topic or launch a Pomodoro / custom countdown below'}
        </p>
      </div>

      {/* Main Countdown Card */}
      <Card className="w-full p-8 text-center">
        <div className="font-mono-timer text-6xl font-semibold tracking-tight text-white">
          {hasTimer ? formatSecondsClock(activeTimer.remainingSeconds) : `${String(customDuration).padStart(2, '0')}:00`}
        </div>

        {hasTimer && (
          <div className="mx-auto mt-5 max-w-md">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1E2333]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7C5CFC] to-[#3B82F6] transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-[#7E879F] tabular-nums">
              <span>Elapsed: {Math.floor(activeTimer.elapsedSeconds / 60)}m</span>
              <span>Extensions used: {activeTimer.extensionCount}</span>
            </div>
          </div>
        )}

        {hasTimer ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {activeTimer.status === 'expired' ? (
              <button
                onClick={() => setExpiredModalOpen(true)}
                className="rounded-lg bg-[#7C5CFC] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6D4AF0]"
              >
                Open Completion / Extension Prompt
              </button>
            ) : (
              <button
                onClick={toggleTimerPause}
                className="flex items-center gap-2 rounded-lg bg-[#7C5CFC] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6D4AF0]"
              >
                {activeTimer.status === 'running' ? (
                  <>
                    <Pause className="h-4 w-4" /> Pause Timer
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" /> Resume Timer
                  </>
                )}
              </button>
            )}
            <button
              onClick={stopTimer}
              className="flex items-center gap-2 rounded-lg border border-[#2C3349] bg-[#1A1E2B] px-4 py-2.5 text-sm font-medium text-[#D7DCE8] hover:border-rose-500/40 hover:text-rose-300"
            >
              <Square className="h-4 w-4" /> Stop Session
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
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
                className="w-72 rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
              >
                <option value="">General Focus (no specific topic)</option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.subjectName} — {t.title} ({t.estimatedMinutes}m)
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1.5 rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-1.5">
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={customDuration}
                  onChange={(e) => setCustomDuration(Math.max(1, Number(e.target.value)))}
                  className="w-14 bg-transparent text-center text-xs text-white focus:outline-none"
                />
                <span className="text-xs text-[#7E879F]">min</span>
              </div>
            </div>

            <div className="flex justify-center gap-3">
              <button
                onClick={() => handleStartFocusTimer('topic')}
                className="flex items-center gap-2 rounded-lg bg-[#7C5CFC] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#6D4AF0]"
              >
                <Play className="h-4 w-4" /> Start Topic Countdown
              </button>
              <button
                onClick={() => handleStartFocusTimer('pomodoro')}
                className="rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/15 px-4 py-2.5 text-xs font-semibold text-[#93C5FD] hover:bg-[#3B82F6]/25"
              >
                Start Pomodoro ({settings?.pomodoroFocusMinutes ?? 25}m)
              </button>
            </div>
          </div>
        )}
      </Card>

      {/* Local 45Hz Binaural Audio Card */}
      <Card className="w-full p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#3B82F6]/35 bg-[#3B82F6]/12 text-[#60A5FA]">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Optional 45Hz Binaural Audio (Local Synth)</h2>
              <p className="mt-0.5 text-xs text-[#8C95AD]">
                200Hz left / 245Hz right pure Web Audio synthesis · Off by default · Zero external network calls
              </p>
              <p className="mt-1 text-[11px] font-medium text-amber-300/90">
                Headphones reminder: Wear stereo headphones for the 45Hz binaural beat effect.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleAudio}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                audioPlaying
                  ? 'border border-[#7C5CFC]/45 bg-[#7C5CFC]/20 text-white'
                  : 'border border-[#2B3348] bg-[#1A1E2B] text-[#D7DCE8] hover:border-[#7C5CFC]'
              }`}
            >
              {audioPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {audioPlaying ? 'Pause 45Hz' : 'Play 45Hz'}
            </button>

            <button
              onClick={toggleMute}
              className="rounded-lg border border-[#2B3348] bg-[#1A1E2B] p-2 text-[#9BA4BA] hover:text-white"
              title={audioMuted ? 'Unmute' : 'Mute'}
            >
              {audioMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              className="w-24 accent-[#7C5CFC]"
              aria-label="45Hz audio volume"
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
