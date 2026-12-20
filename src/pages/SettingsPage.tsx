import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import type { AiProviderType, ApiKeyStatus, AppSettings, ExplanationLanguage } from '@shared/types';
import { Card } from '@/components/common/CommonUi';
import { NeuralMemoji } from '@/components/neural/NeuralMemoji';
import { cloudSync } from '@/services/cloudSyncService';
import { getSupabaseClient } from '@/services/supabaseClient';
import { useAppStore } from '@/stores/useAppStore';
import { useUiPreferences, type ThemeMode } from '@/stores/useUiPreferences';

const PROVIDER_MODELS: Record<AiProviderType, string> = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  custom: 'llama3.1',
};

export function SettingsPage() {
  const {
    setSettings: setStoreSettings,
    pushToast,
    authUser,
    setAuthUser,
    syncStatus,
    setPasswordRecoveryOpen,
  } = useAppStore();

  const {
    themeMode,
    setThemeMode,
    memojiGender,
    setMemojiGender,
    voiceAutoSpeak,
    setVoiceAutoSpeak,
    calendarNotificationsEnabled,
    setCalendarNotificationsEnabled,
  } = useUiPreferences();

  const [form, setForm] = useState<AppSettings | null>(null);
  const [keyStatuses, setKeyStatuses] = useState<ApiKeyStatus[]>([]);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [testingAi, setTestingAi] = useState(false);
  const [profileName, setProfileName] = useState(authUser?.fullName ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setProfileName(authUser?.fullName ?? '');
  }, [authUser?.fullName]);

  const loadAll = async () => {
    const [s, keys] = await Promise.all([
      window.studyforge.getSettings(),
      window.studyforge.getApiKeyStatuses(),
    ]);
    setForm(s);
    setStoreSettings(s);
    setKeyStatuses(keys);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  if (!form) return null;

  const currentKeyStatus = keyStatuses.find((k) => k.provider === form.aiProvider);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await window.studyforge.updateSettings(form);
      setForm(updated);
      setStoreSettings(updated);
      pushToast('success', 'Settings saved.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save settings');
    }
  };

  const isDesktopElectron =
    typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron');
  const vaultLabel = isDesktopElectron
    ? 'Windows DPAPI (Electron safeStorage)'
    : 'Android Encrypted Storage (WebCrypto AES-GCM)';

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) return;
    try {
      await window.studyforge.saveApiKey(form.aiProvider, apiKeyInput.trim());
      setApiKeyInput('');
      await loadAll();
      pushToast('success', `API key encrypted and stored locally for ${form.aiProvider}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to store API key');
    }
  };

  const handleDeleteKey = async (provider: AiProviderType) => {
    await window.studyforge.deleteApiKey(provider);
    await loadAll();
    pushToast('info', `Removed stored key for ${provider}.`);
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    try {
      const res = await window.studyforge.testAiConnection();
      pushToast(res.ok ? 'success' : 'error', res.ok ? `Connected: ${res.message}` : res.message);
    } finally {
      setTestingAi(false);
    }
  };

  const handleExportCsv = async (kind: 'topics' | 'revisions' | 'sessions') => {
    const res = await window.studyforge.exportCsv(kind);
    if (res.saved && res.filePath) {
      pushToast('success', `Exported CSV to ${res.filePath}`);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    const client = getSupabaseClient();
    if (!client) return;
    const cleanName = profileName.trim();
    if (cleanName.length < 2) {
      pushToast('error', 'Name must be at least 2 characters.');
      return;
    }
    setSavingProfile(true);
    try {
      const [{ error: authErr }, { error: profErr }] = await Promise.all([
        client.auth.updateUser({ data: { full_name: cleanName } }),
        client
          .from('user_profiles')
          .upsert({ id: authUser.id, email: authUser.email, full_name: cleanName }),
      ]);
      if (authErr || profErr) {
        pushToast('error', authErr?.message ?? profErr?.message ?? 'Profile update failed');
        return;
      }
      setAuthUser({ ...authUser, fullName: cleanName });
      pushToast('success', 'Profile updated.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleForceUploadLocal = async () => {
    const count = await window.studyforge.syncQueueAllLocalForUpload();
    await cloudSync.syncNow();
    pushToast('success', `Synchronized ${count} local records with cloud.`);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      cloudSync.stop();
      const client = getSupabaseClient();
      if (client) {
        await client.auth.signOut();
      }
      pushToast('info', 'Signed out cleanly.');
    } finally {
      setLoggingOut(false);
    }
  };

  const themeOptions: Array<{ id: ThemeMode; label: string; desc: string; icon: typeof Moon }> = [
    { id: 'dark', label: 'Dark Mode', desc: 'Deep navy & charcoal', icon: Moon },
    { id: 'light', label: 'Light Mode', desc: 'Clean airy minimalism', icon: Sun },
    { id: 'system', label: 'System Default', desc: 'Follows OS theme', icon: Monitor },
  ];

  return (
    <div className="animate-neural-fade-up mx-auto max-w-4xl space-y-6 pb-6">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">
          Settings, Theme &amp; Security
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Customize STUDYFORGE appearance, Memoji companion, cloud sync, encrypted AI keys, and exports
        </p>
      </div>

      {/* Appearance & Memoji Companion Preferences */}
      <Card className="space-y-5">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-5 w-5 text-[#8E72F5]" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Appearance &amp; AI Companion
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Persisted automatically across sessions
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = themeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setThemeMode(opt.id)}
                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[#7657D9] bg-[#7657D9]/15'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    active ? 'bg-[#7657D9] text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{opt.label}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">{opt.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-4">
          <div className="mb-3 text-xs font-semibold text-[var(--text-secondary)]">
            Floating Memoji Avatar
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(['male', 'female'] as const).map((g) => {
              const active = memojiGender === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setMemojiGender(g)}
                  className={`flex items-center gap-4 rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? 'border-[#7657D9] bg-[#7657D9]/14'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <NeuralMemoji
                    gender={g}
                    expression="happy"
                    size={56}
                    interactive={false}
                    showOrb={false}
                  />
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] capitalize">
                      {g} Memoji
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Expressive floating head companion
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={voiceAutoSpeak}
              onChange={(e) => setVoiceAutoSpeak(e.target.checked)}
              className="accent-[#7657D9]"
            />
            Automatically read AI Tutor replies aloud using browser SpeechSynthesis
          </label>
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={calendarNotificationsEnabled}
              onChange={(e) => setCalendarNotificationsEnabled(e.target.checked)}
              className="accent-[#7657D9]"
            />
            Enable calendar event reminder notifications
          </label>
        </div>
      </Card>

      {/* Account, Profile & Cloud Sync */}
      {authUser && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <UserCircle2 className="h-5 w-5 text-[#8E72F5]" />
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Account &amp; Cloud Sync
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Signed in as <span className="text-[var(--text-primary)]">{authUser.email}</span>{' '}
                  · Plan: <span className="uppercase text-[#8E72F5]">{authUser.planTier}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPasswordRecoveryOpen(true)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[#7657D9]"
              >
                Change Password
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/20 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                {loggingOut ? 'Signing out...' : 'Sign Out'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-[var(--text-muted)]">Display Name</label>
              <input
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Your name"
                className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="w-full rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
              >
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <Cloud
                className={`h-4 w-4 ${
                  syncStatus.status === 'offline'
                    ? 'text-amber-400'
                    : syncStatus.status === 'error'
                    ? 'text-rose-400'
                    : 'text-emerald-400'
                }`}
              />
              <span>
                Status: <strong className="text-[var(--text-primary)]">{syncStatus.status}</strong>
                {syncStatus.pendingCount > 0 ? ` (${syncStatus.pendingCount} pending)` : ''}
                {syncStatus.lastSyncedAt
                  ? ` · Last synced ${new Date(syncStatus.lastSyncedAt).toLocaleTimeString()}`
                  : ''}
              </span>
              {syncStatus.errorMessage && (
                <span className="text-rose-400">· {syncStatus.errorMessage}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void cloudSync.syncNow()}
                className="flex items-center gap-1.5 rounded-xl border border-[#7397E8]/40 bg-[#7397E8]/15 px-3 py-1.5 text-xs font-medium text-[#7397E8] hover:bg-[#7397E8]/25"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncStatus.status === 'syncing' ? 'animate-spin' : ''}`}
                />
                Sync Now
              </button>
              <button
                type="button"
                onClick={handleForceUploadLocal}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[#7657D9]"
              >
                Re-Sync All Local Data
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Secure AI Key Vault */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Integration &amp; Secure Key Storage
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Keys are encrypted via {vaultLabel} and stay strictly on your device.
              </p>
            </div>
          </div>
          {currentKeyStatus && (
            <span
              className={`rounded-full border px-3 py-1 text-[11px] font-medium ${
                currentKeyStatus.configured
                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
              }`}
            >
              {currentKeyStatus.configured
                ? `Configured (${currentKeyStatus.maskedKey})`
                : 'Not configured'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs text-[var(--text-muted)]">AI Provider</label>
            <select
              value={form.aiProvider}
              onChange={(e) => {
                const p = e.target.value as AiProviderType;
                setForm({ ...form, aiProvider: p, aiModel: PROVIDER_MODELS[p] });
              }}
              className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="custom">Custom (OpenAI-compatible)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)]">Model ID</label>
            <input
              value={form.aiModel}
              onChange={(e) => setForm({ ...form, aiModel: e.target.value })}
              className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)]">Default AI Language</label>
            <select
              value={form.defaultLanguage}
              onChange={(e) =>
                setForm({ ...form, defaultLanguage: e.target.value as ExplanationLanguage })
              }
              className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
            >
              <option value="english">English</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </div>
        </div>

        {form.aiProvider === 'custom' && (
          <div>
            <label className="block text-xs text-[var(--text-muted)]">
              Custom Base URL (e.g., http://localhost:11434/v1)
            </label>
            <input
              value={form.aiBaseUrl}
              onChange={(e) => setForm({ ...form, aiBaseUrl: e.target.value })}
              placeholder="http://localhost:11434/v1"
              className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
          <div className="relative flex-1">
            <KeyRound className="absolute top-2.5 left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={`Enter ${form.aiProvider} API key to encrypt locally...`}
              className="neural-input w-full rounded-xl py-2 pr-3 pl-9 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveKey}
            disabled={!apiKeyInput.trim()}
            className="rounded-full bg-[#7657D9] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            Save Key Securely
          </button>
          {currentKeyStatus?.configured && (
            <>
              <button
                type="button"
                disabled={testingAi}
                onClick={handleTestAi}
                className="rounded-full border border-[#7397E8]/40 bg-[#7397E8]/15 px-3.5 py-2 text-xs font-medium text-[#7397E8]"
              >
                {testingAi ? 'Testing...' : 'Test Connection'}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteKey(form.aiProvider)}
                className="rounded-full border border-rose-500/35 bg-rose-500/12 p-2 text-rose-400 hover:bg-rose-500/20"
                title="Remove stored API key"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={form.shareStudyContextWithAi}
            onChange={(e) => setForm({ ...form, shareStudyContextWithAi: e.target.checked })}
            className="accent-[#7657D9]"
          />
          Share sanitized study progress metadata (subjects, deadlines, exam dates, quiz accuracy)
          with AI Assistant
        </label>
      </Card>

      {/* Goals, Pomodoro, Notifications */}
      <form onSubmit={handleSaveSettings}>
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Study Goals, Pomodoro &amp; Notifications
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)]">
                Daily Study Goal (minutes)
              </label>
              <input
                type="number"
                min={15}
                max={960}
                value={form.dailyGoalMinutes}
                onChange={(e) => setForm({ ...form, dailyGoalMinutes: Number(e.target.value) })}
                className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Daily Topics Target</label>
              <input
                type="number"
                min={1}
                max={30}
                value={form.dailyGoalTopics}
                onChange={(e) => setForm({ ...form, dailyGoalTopics: Number(e.target.value) })}
                className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Pomodoro Focus (min)</label>
              <input
                type="number"
                min={5}
                max={120}
                value={form.pomodoroFocusMinutes}
                onChange={(e) => setForm({ ...form, pomodoroFocusMinutes: Number(e.target.value) })}
                className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Short Break (min)</label>
              <input
                type="number"
                min={1}
                max={45}
                value={form.pomodoroShortBreakMinutes}
                onChange={(e) =>
                  setForm({ ...form, pomodoroShortBreakMinutes: Number(e.target.value) })
                }
                className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Long Break (min)</label>
              <input
                type="number"
                min={5}
                max={60}
                value={form.pomodoroLongBreakMinutes}
                onChange={(e) =>
                  setForm({ ...form, pomodoroLongBreakMinutes: Number(e.target.value) })
                }
                className="neural-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={form.desktopNotifications}
                onChange={(e) => setForm({ ...form, desktopNotifications: e.target.checked })}
                className="accent-[#7657D9]"
              />
              Enable local notifications (timer complete, revisions due, exam alerts)
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={form.revisionReminderEnabled}
                onChange={(e) => setForm({ ...form, revisionReminderEnabled: e.target.checked })}
                className="accent-[#7657D9]"
              />
              Enable automatic spaced-repetition reminders
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-5 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              <Check className="h-3.5 w-3.5" /> Save Preferences
            </button>
          </div>
        </Card>
      </form>

      {/* CSV Export */}
      <Card className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Export Study Data (CSV)</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Export topics, spaced-repetition schedules, or logged study sessions for external
          spreadsheets or backups.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => handleExportCsv('topics')}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[#7657D9]"
          >
            <Download className="h-3.5 w-3.5 text-[#8E72F5]" /> Export Topics CSV
          </button>
          <button
            onClick={() => handleExportCsv('revisions')}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[#7657D9]"
          >
            <Download className="h-3.5 w-3.5 text-[#7397E8]" /> Export Revisions CSV
          </button>
          <button
            onClick={() => handleExportCsv('sessions')}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[#7657D9]"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" /> Export Study Sessions CSV
          </button>
        </div>
      </Card>
    </div>
  );
}
