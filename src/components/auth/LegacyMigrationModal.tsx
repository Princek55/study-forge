import { useState } from 'react';
import { ArrowUpRight, Database, ShieldCheck } from 'lucide-react';
import { cloudSync } from '@/services/cloudSyncService';
import { useAppStore } from '@/stores/useAppStore';

export function LegacyMigrationModal() {
  const {
    authUser,
    legacyMigration,
    setLegacyMigration,
    setSettings,
    setRevisionBadges,
    bumpDataVersion,
    pushToast,
  } = useAppStore();
  const [migrating, setMigrating] = useState(false);

  if (
    !authUser ||
    !legacyMigration ||
    !legacyMigration.hasLegacyData ||
    legacyMigration.alreadyMigrated
  ) {
    return null;
  }

  const handleMigrate = async () => {
    setMigrating(true);
    try {
      const result = await window.studyforge.migrateLegacyDataToCurrentUser();
      setLegacyMigration(result);

      const [settings, summary] = await Promise.all([
        window.studyforge.getSettings(),
        window.studyforge.getDashboardSummary(),
      ]);
      setSettings(settings);
      setRevisionBadges(summary.overdueRevisionsCount, summary.dueTodayRevisionsCount);
      bumpDataVersion();

      await cloudSync.syncNow();
      pushToast('success', 'Existing study records imported to your workspace!');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Import failed');
    } finally {
      setMigrating(false);
    }
  };

  const handleSkip = async () => {
    await window.studyforge.dismissLegacyMigrationPrompt();
    setLegacyMigration({ ...legacyMigration, alreadyMigrated: true, hasLegacyData: false });
    pushToast('info', 'Skipped import. Starting with your current workspace.');
  };

  return (
    <div className="sf-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
      <div className="neural-card sf-modal-in w-full max-w-lg rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Existing Study Data Detected
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              We found existing STUDYFORGE records on this device. Would you like to import and
              keep them in{' '}
              <span className="font-semibold text-[var(--text-primary)]">{authUser.email}</span>?
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-center">
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {legacyMigration.subjectsCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Subjects</div>
          </div>
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {legacyMigration.topicsCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Topics</div>
          </div>
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {legacyMigration.sessionsCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Study Sessions</div>
          </div>
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {legacyMigration.revisionsCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Revisions</div>
          </div>
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {legacyMigration.examsCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Exams</div>
          </div>
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {legacyMigration.notesCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Saved Notes</div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            Your records stay private to your account and safely preserved on this device.
          </span>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={migrating}
            onClick={handleSkip}
            className="sf-btn-secondary min-h-[40px] rounded-xl px-4 py-2 text-xs"
          >
            Start Fresh (Skip)
          </button>
          <button
            type="button"
            disabled={migrating}
            onClick={handleMigrate}
            className="sf-btn-primary flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            {migrating ? 'Importing...' : 'Import & Sync My Data'}
          </button>
        </div>
      </div>
    </div>
  );
}
