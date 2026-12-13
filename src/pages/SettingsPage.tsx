import { useEffect, useState } from 'react';
import { Check, Download, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import type { AiProviderType, ApiKeyStatus, AppSettings, ExplanationLanguage } from '@shared/types';
import { Card } from '@/components/common/CommonUi';
import { useAppStore } from '@/stores/useAppStore';

const PROVIDER_MODELS: Record<AiProviderType, string> = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  custom: 'llama3.1',
};

export function SettingsPage() {
  const { setSettings: setStoreSettings, pushToast } = useAppStore();
  const [form, setForm] = useState<AppSettings | null>(null);
  const [keyStatuses, setKeyStatuses] = useState<ApiKeyStatus[]>([]);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [testingAi, setTestingAi] = useState(false);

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

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) return;
    try {
      await window.studyforge.saveApiKey(form.aiProvider, apiKeyInput.trim());
      setApiKeyInput('');
      await loadAll();
      pushToast('success', `API key encrypted and stored via Windows DPAPI for ${form.aiProvider}.`);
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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Settings &amp; Security</h1>
        <p className="text-xs text-[#8C95AD]">
          Configure daily study goals, Pomodoro timers, Windows DPAPI AI API keys, and CSV exports
        </p>
      </div>

      {/* Secure AI Key Vault */}
      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                AI Integration &amp; Windows Secure Key Storage
              </h2>
              <p className="text-xs text-[#8C95AD]">
                Keys are encrypted via Windows DPAPI (Electron safeStorage) and never exposed to the frontend.
              </p>
            </div>
          </div>
          {currentKeyStatus && (
            <span
              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                currentKeyStatus.configured
                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#2B3348] bg-[#1A1E2B] text-[#8C95AD]'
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
            <label className="block text-xs text-[#8C95AD]">AI Provider</label>
            <select
              value={form.aiProvider}
              onChange={(e) => {
                const p = e.target.value as AiProviderType;
                setForm({ ...form, aiProvider: p, aiModel: PROVIDER_MODELS[p] });
              }}
              className="mt-1 w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="custom">Custom (OpenAI-compatible)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#8C95AD]">Model ID</label>
            <input
              value={form.aiModel}
              onChange={(e) => setForm({ ...form, aiModel: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-[#8C95AD]">Default AI Language</label>
            <select
              value={form.defaultLanguage}
              onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value as ExplanationLanguage })}
              className="mt-1 w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
            >
              <option value="english">English</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </div>
        </div>

        {form.aiProvider === 'custom' && (
          <div>
            <label className="block text-xs text-[#8C95AD]">
              Custom Base URL (e.g., http://localhost:11434/v1)
            </label>
            <input
              value={form.aiBaseUrl}
              onChange={(e) => setForm({ ...form, aiBaseUrl: e.target.value })}
              placeholder="http://localhost:11434/v1"
              className="mt-1 w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[#23293B] pt-3">
          <div className="relative flex-1">
            <KeyRound className="absolute top-2.5 left-3 h-3.5 w-3.5 text-[#7E879F]" />
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={`Enter ${form.aiProvider} API key to encrypt locally...`}
              className="w-full rounded-lg border border-[#2B3348] bg-[#0D1017] py-2 pr-3 pl-9 text-xs text-white focus:border-[#7C5CFC] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveKey}
            disabled={!apiKeyInput.trim()}
            className="rounded-lg bg-[#7C5CFC] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            Save Key Securely
          </button>
          {currentKeyStatus?.configured && (
            <>
              <button
                type="button"
                disabled={testingAi}
                onClick={handleTestAi}
                className="rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/15 px-3 py-2 text-xs font-medium text-[#93C5FD]"
              >
                {testingAi ? 'Testing...' : 'Test Connection'}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteKey(form.aiProvider)}
                className="rounded-lg border border-rose-500/35 bg-rose-500/12 p-2 text-rose-300 hover:bg-rose-500/20"
                title="Remove stored API key"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-[#CBD2E3]">
          <input
            type="checkbox"
            checked={form.shareStudyContextWithAi}
            onChange={(e) => setForm({ ...form, shareStudyContextWithAi: e.target.checked })}
            className="accent-[#7C5CFC]"
          />
          Share sanitized study progress metadata (subjects, deadlines, exam dates, quiz accuracy) with AI Assistant
        </label>
      </Card>

      {/* Goals, Pomodoro, Notifications */}
      <form onSubmit={handleSaveSettings}>
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-white">Study Goals, Pomodoro &amp; Notifications</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-[#8C95AD]">Daily Study Goal (minutes)</label>
              <input
                type="number"
                min={15}
                max={960}
                value={form.dailyGoalMinutes}
                onChange={(e) => setForm({ ...form, dailyGoalMinutes: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8C95AD]">Daily Topics Target</label>
              <input
                type="number"
                min={1}
                max={30}
                value={form.dailyGoalTopics}
                onChange={(e) => setForm({ ...form, dailyGoalTopics: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8C95AD]">Pomodoro Focus (min)</label>
              <input
                type="number"
                min={5}
                max={120}
                value={form.pomodoroFocusMinutes}
                onChange={(e) => setForm({ ...form, pomodoroFocusMinutes: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8C95AD]">Short Break (min)</label>
              <input
                type="number"
                min={1}
                max={45}
                value={form.pomodoroShortBreakMinutes}
                onChange={(e) =>
                  setForm({ ...form, pomodoroShortBreakMinutes: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8C95AD]">Long Break (min)</label>
              <input
                type="number"
                min={5}
                max={60}
                value={form.pomodoroLongBreakMinutes}
                onChange={(e) =>
                  setForm({ ...form, pomodoroLongBreakMinutes: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-[#2B3348] bg-[#0D1017] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-[#23293B] pt-3">
            <label className="flex items-center gap-2 text-xs text-[#CBD2E3]">
              <input
                type="checkbox"
                checked={form.desktopNotifications}
                onChange={(e) => setForm({ ...form, desktopNotifications: e.target.checked })}
                className="accent-[#7C5CFC]"
              />
              Enable Windows desktop notifications (timer complete, revisions due, exam alerts)
            </label>
            <label className="flex items-center gap-2 text-xs text-[#CBD2E3]">
              <input
                type="checkbox"
                checked={form.revisionReminderEnabled}
                onChange={(e) => setForm({ ...form, revisionReminderEnabled: e.target.checked })}
                className="accent-[#7C5CFC]"
              />
              Enable automatic spaced-repetition reminders
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              <Check className="h-3.5 w-3.5" /> Save Preferences
            </button>
          </div>
        </Card>
      </form>

      {/* CSV Export */}
      <Card className="space-y-3">
        <h2 className="text-sm font-semibold text-white">Export Study Data (CSV)</h2>
        <p className="text-xs text-[#8C95AD]">
          Export topics, spaced-repetition schedules, or logged study sessions for external spreadsheets or backups.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => handleExportCsv('topics')}
            className="flex items-center gap-1.5 rounded-lg border border-[#2B3348] bg-[#1A1E2B] px-3.5 py-2 text-xs font-medium text-white hover:border-[#7C5CFC]"
          >
            <Download className="h-3.5 w-3.5 text-[#A78BFA]" /> Export Topics CSV
          </button>
          <button
            onClick={() => handleExportCsv('revisions')}
            className="flex items-center gap-1.5 rounded-lg border border-[#2B3348] bg-[#1A1E2B] px-3.5 py-2 text-xs font-medium text-white hover:border-[#7C5CFC]"
          >
            <Download className="h-3.5 w-3.5 text-[#60A5FA]" /> Export Revisions CSV
          </button>
          <button
            onClick={() => handleExportCsv('sessions')}
            className="flex items-center gap-1.5 rounded-lg border border-[#2B3348] bg-[#1A1E2B] px-3.5 py-2 text-xs font-medium text-white hover:border-[#7C5CFC]"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" /> Export Study Sessions CSV
          </button>
        </div>
      </Card>
    </div>
  );
}
