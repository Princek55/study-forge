import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  Download,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
  Trash2,
  UserCircle2,
  Volume2,
} from 'lucide-react';
import type { AiProviderType, ApiKeyStatus, AppSettings, ExplanationLanguage } from '@shared/types';
import { Card } from '@/components/common/CommonUi';
import { NeuralMemoji } from '@/components/neural/NeuralMemoji';
import { useVoiceAssistant } from '@/hooks/useVoiceAssistant';
import { cloudSync } from '@/services/cloudSyncService';
import {
  clearCachedProfileOnExplicitSignOut,
  isOfflineLocalUser,
} from '@/services/offlineCache';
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
    isOnline,
    setPasswordRecoveryOpen,
  } = useAppStore();

  const {
    themeMode,
    setThemeMode,
    memojiGender,
    setMemojiGender,
    voiceAutoSpeak,
    setVoiceAutoSpeak,
    preferredMaleVoiceUri,
    setPreferredMaleVoiceUri,
    preferredFemaleVoiceUri,
    setPreferredFemaleVoiceUri,
    voiceRate,
    setVoiceRate,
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

  const voice = useVoiceAssistant({
    lang: form?.defaultLanguage === 'hinglish' ? 'en-IN' : 'en-US',
  });

  const maleSelection = voice.getSelectionForGender('male');
  const femaleSelection = voice.getSelectionForGender('female');
  const activeSelection = memojiGender === 'female' ? femaleSelection : maleSelection;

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
    ? 'Windows secure credential storage'
    : 'device encrypted storage';

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) return;
    try {
      await window.studyforge.saveApiKey(form.aiProvider, apiKeyInput.trim());
      setApiKeyInput('');
      await loadAll();
      pushToast('success', `API key encrypted and saved on this device for ${form.aiProvider}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save API key');
    }
  };

  const handleDeleteKey = async (provider: AiProviderType) => {
    await window.studyforge.deleteApiKey(provider);
    await loadAll();
    pushToast('info', `Removed saved key for ${provider}.`);
  };

  const handleTestAi = async () => {
    if (!isOnline) {
      pushToast('info', 'Testing the AI connection requires an internet connection.');
      return;
    }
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
    if (!isOnline) {
      pushToast('info', 'Updating your cloud profile requires an internet connection.');
      return;
    }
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
    if (!isOnline) {
      pushToast('info', 'Cloud sync will run automatically once you are back online.');
      return;
    }
    const count = await window.studyforge.syncQueueAllLocalForUpload();
    await cloudSync.syncNow();
    pushToast('success', `Synchronized ${count} records with cloud.`);
  };

  const isLocalOnlyUser = isOfflineLocalUser(authUser?.id);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      cloudSync.stop();
      clearCachedProfileOnExplicitSignOut();
      if (!isLocalOnlyUser) {
        const client = getSupabaseClient();
        if (client) {
          await client.auth.signOut();
        }
        pushToast('info', 'Signed out cleanly.');
      } else {
        setAuthUser(null);
        useAppStore.getState().setActiveTimer(null);
        pushToast('info', 'Sign in to enable cloud sync.');
      }
    } finally {
      setLoggingOut(false);
    }
  };

  const handlePreviewVoice = (gender: 'male' | 'female') => {
    if (voice.isSpeaking) {
      voice.stopSpeaking();
      return;
    }
    const res = voice.previewVoice(gender);
    if (!res.ok && res.error) {
      pushToast('info', res.error);
    }
  };

  const themeOptions: Array<{ id: ThemeMode; label: string; desc: string; icon: typeof Moon }> = [
    { id: 'light', label: 'Sky Light', desc: 'Clean sky blue & white', icon: Sun },
    { id: 'dark', label: 'Night Sky', desc: 'Deep navy & sky blue', icon: Moon },
    { id: 'system', label: 'System Default', desc: 'Follows device theme', icon: Monitor },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">
          Settings, Voices &amp; Security
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Customize appearance, natural AI voices, cloud sync, encrypted AI keys, and study goals
        </p>
      </div>

      {/* Appearance */}
      <Card className="space-y-5">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-5 w-5 text-[var(--accent-primary)]" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Appearance</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Saved automatically on this device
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
                className={`sf-press flex min-h-[58px] items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    active
                      ? 'bg-[var(--accent-primary)] text-white dark:text-[#082f49]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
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
      </Card>

      {/* Human-Like AI Voices & Companion */}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Volume2 className="h-5 w-5 text-[var(--accent-primary)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Assistant Voice &amp; Avatar
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Choose a natural male or female voice from your device&apos;s speech engine
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handlePreviewVoice(memojiGender)}
            disabled={!voice.isSynthesisSupported}
            className="sf-btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs"
          >
            {voice.isSpeaking ? (
              <>
                <Square className="h-3.5 w-3.5" /> Stop Preview
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /> Preview {memojiGender === 'female' ? 'Female' : 'Male'} Voice
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              {
                gender: 'female' as const,
                label: 'Female Voice',
                selection: femaleSelection,
              },
              {
                gender: 'male' as const,
                label: 'Male Voice',
                selection: maleSelection,
              },
            ] as const
          ).map((item) => {
            const active = memojiGender === item.gender;
            const available = item.selection.status === 'matched';
            return (
              <button
                key={item.gender}
                type="button"
                onClick={() => {
                  voice.stopSpeaking();
                  voice.clearVoiceError();
                  setMemojiGender(item.gender);
                }}
                className={`sf-press flex items-center gap-4 rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <NeuralMemoji
                  gender={item.gender}
                  expression="happy"
                  size={56}
                  interactive={false}
                  showOrb={false}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        available
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {available ? `${item.selection.matchingVoices.length} ready` : 'Unavailable'}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                    {item.selection.selectedVoice
                      ? item.selection.selectedVoice.name
                      : `No ${item.gender} voice detected on device`}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Specific voice picker & speaking rate */}
        {activeSelection.status === 'matched' ? (
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Selected {memojiGender === 'female' ? 'Female' : 'Male'} Voice
              </label>
              <select
                value={
                  (memojiGender === 'female'
                    ? preferredFemaleVoiceUri
                    : preferredMaleVoiceUri) ??
                  activeSelection.selectedVoice?.voiceURI ??
                  ''
                }
                onChange={(e) => {
                  const uri = e.target.value || null;
                  if (memojiGender === 'female') setPreferredFemaleVoiceUri(uri);
                  else setPreferredMaleVoiceUri(uri);
                }}
                className="neural-input mt-1.5 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
              >
                {activeSelection.matchingVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
                <label htmlFor="voice-rate-slider">Speaking Pace</label>
                <span className="tabular-nums text-[var(--accent-text)]">
                  {voiceRate.toFixed(2)}×
                </span>
              </div>
              <input
                id="voice-rate-slider"
                type="range"
                min={0.8}
                max={1.2}
                step={0.02}
                value={voiceRate}
                onChange={(e) => setVoiceRate(Number(e.target.value))}
                className="mt-3 w-full accent-[#0284C7]"
              />
              <div className="mt-1 flex justify-between text-[10px] text-[var(--text-muted)]">
                <span>Relaxed</span>
                <span>Natural</span>
                <span>Brisk</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {activeSelection.message ??
                `No ${memojiGender} voice is available on this device. STUDYFORGE will not silently switch to the opposite gender.`}
            </span>
          </div>
        )}

        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={voiceAutoSpeak}
              onChange={(e) => setVoiceAutoSpeak(e.target.checked)}
              className="h-4 w-4 accent-[#0284C7]"
            />
            Automatically read AI Assistant replies aloud
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={calendarNotificationsEnabled}
              onChange={(e) => setCalendarNotificationsEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#0284C7]"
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
              <UserCircle2 className="h-5 w-5 text-[var(--accent-primary)]" />
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Account &amp; Cloud Sync
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Signed in as{' '}
                  <span className="font-medium text-[var(--text-primary)]">{authUser.email}</span>{' '}
                  · Plan:{' '}
                  <span className="font-semibold uppercase text-[var(--accent-text)]">
                    {authUser.planTier}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPasswordRecoveryOpen(true)}
                className="sf-btn-secondary min-h-[38px] rounded-xl px-3 py-1.5 text-xs"
              >
                Change Password
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
                className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                  isLocalOnlyUser
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-500/12 dark:text-rose-300'
                }`}
              >
                <LogOut className="h-3.5 w-3.5" />
                {isLocalOnlyUser
                  ? 'Sign In to Sync'
                  : loggingOut
                  ? 'Signing out...'
                  : 'Sign Out'}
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
                className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={savingProfile || !isOnline}
                className="sf-btn-primary min-h-[42px] w-full rounded-full px-4 py-2 text-xs"
              >
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <Cloud
                className={`h-4 w-4 ${
                  !isOnline || syncStatus.status === 'offline'
                    ? 'text-amber-600 dark:text-amber-400'
                    : syncStatus.status === 'error'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
              <span>
                Status:{' '}
                <strong className="text-[var(--text-primary)]">
                  {isOnline ? syncStatus.status : 'offline'}
                </strong>
                {syncStatus.pendingCount > 0 ? ` (${syncStatus.pendingCount} pending)` : ''}
                {syncStatus.lastSyncedAt
                  ? ` · Last synced ${new Date(syncStatus.lastSyncedAt).toLocaleTimeString()}`
                  : ''}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void cloudSync.syncNow()}
                disabled={!isOnline}
                className="sf-btn-secondary flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--accent-text)] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncStatus.status === 'syncing' ? 'animate-spin' : ''}`}
                />
                Sync Now
              </button>
              <button
                type="button"
                onClick={handleForceUploadLocal}
                disabled={!isOnline}
                className="sf-btn-secondary min-h-[38px] rounded-xl px-3 py-1.5 text-xs disabled:opacity-50"
              >
                Re-Sync Local Data
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Secure AI Key Vault */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Integration &amp; Secure Key Storage
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                API keys are protected using {vaultLabel} and stay strictly on your device.
              </p>
            </div>
          </div>
          {currentKeyStatus && (
            <span
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                currentKeyStatus.configured
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
              }`}
            >
              {currentKeyStatus.configured ? 'Key Configured' : 'Not configured'}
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
              className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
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
              className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)]">Default AI Language</label>
            <select
              value={form.defaultLanguage}
              onChange={(e) =>
                setForm({ ...form, defaultLanguage: e.target.value as ExplanationLanguage })
              }
              className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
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
              className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
          <div className="relative min-w-[200px] flex-1">
            <KeyRound className="absolute top-3 left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={`Enter ${form.aiProvider} API key...`}
              className="neural-input min-h-[42px] w-full rounded-xl py-2 pr-3 pl-9 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveKey}
            disabled={!apiKeyInput.trim()}
            className="sf-btn-primary min-h-[42px] rounded-full px-4 py-2 text-xs"
          >
            Save Key Securely
          </button>
          {currentKeyStatus?.configured && (
            <>
              <button
                type="button"
                disabled={testingAi || !isOnline}
                onClick={handleTestAi}
                className="sf-btn-secondary min-h-[42px] rounded-full px-3.5 py-2 text-xs font-semibold text-[var(--accent-text)] disabled:opacity-50"
              >
                {testingAi ? 'Testing...' : 'Test Connection'}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteKey(form.aiProvider)}
                className="flex h-[42px] w-[42px] items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-500/12 dark:text-rose-300"
                title="Remove saved API key"
                aria-label="Remove saved API key"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={form.shareStudyContextWithAi}
            onChange={(e) => setForm({ ...form, shareStudyContextWithAi: e.target.checked })}
            className="h-4 w-4 accent-[#0284C7]"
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
                className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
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
                className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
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
                className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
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
                className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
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
                className="neural-input mt-1 min-h-[42px] w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={form.desktopNotifications}
                onChange={(e) => setForm({ ...form, desktopNotifications: e.target.checked })}
                className="h-4 w-4 accent-[#0284C7]"
              />
              Enable local notifications (timer complete, revisions due, exam alerts)
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={form.revisionReminderEnabled}
                onChange={(e) => setForm({ ...form, revisionReminderEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#0284C7]"
              />
              Enable automatic spaced-repetition reminders
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="sf-btn-primary flex min-h-[42px] items-center gap-1.5 rounded-full px-5 py-2 text-xs"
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
          Export topics, spaced-repetition schedules, or logged study sessions for backup or
          spreadsheets.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => handleExportCsv('topics')}
            className="sf-btn-secondary flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> Export Topics CSV
          </button>
          <button
            onClick={() => handleExportCsv('revisions')}
            className="sf-btn-secondary flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> Export Revisions CSV
          </button>
          <button
            onClick={() => handleExportCsv('sessions')}
            className="sf-btn-secondary flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> Export
            Study Sessions CSV
          </button>
        </div>
      </Card>
    </div>
  );
}
