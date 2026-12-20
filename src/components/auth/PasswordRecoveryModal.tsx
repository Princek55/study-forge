import { useState } from 'react';
import { KeyRound, ShieldCheck, X } from 'lucide-react';
import { getSupabaseClient } from '@/services/supabaseClient';
import { useAppStore } from '@/stores/useAppStore';

export function PasswordRecoveryModal() {
  const { passwordRecoveryOpen, setPasswordRecoveryOpen, pushToast } = useAppStore();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!passwordRecoveryOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (newPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    const client = getSupabaseClient();
    if (!client) return;

    setSaving(true);
    try {
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      pushToast('success', 'Password updated successfully.');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordRecoveryOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#8E72F5]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Set New Password</h2>
          </div>
          <button
            type="button"
            onClick={() => setPasswordRecoveryOpen(false)}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs text-[var(--text-secondary)]">New Password</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-xs text-white focus:border-[#7657D9] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)]">Confirm New Password</label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-xs text-white focus:border-[#7657D9] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Encrypted session
            </span>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#7657D9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6747CC] disabled:opacity-50"
            >
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
