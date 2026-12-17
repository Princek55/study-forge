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

  if (!authUser || !legacyMigration || !legacyMigration.hasLegacyData || legacyMigration.alreadyMigrated) {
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
      pushToast('success', 'Local study data migrated to your private cloud account!');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Migration failed');
    } finally {
      setMigrating(false);
    }
  };

  const handleSkip = async () => {
    await window.studyforge.dismissLegacyMigrationPrompt();
    setLegacyMigration({ ...legacyMigration, alreadyMigrated: true, hasLegacyData: false });
    pushToast('info', 'Skipped local data import. Starting with your cloud workspace.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-[#2B3348] bg-[#121622] p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#7C5CFC]/40 bg-[#7C5CFC]/15 text-[#A78BFA]">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Existing Local Study Data Detected
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#8C95AD]">
              We found existing STUDYFORGE data stored locally on this device. Would you like to
              import and sync it into{' '}
              <span className="font-medium text-white">{authUser.email}</span>?
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-[#202638] bg-[#0B0D13] p-3.5 text-center">
          <div>
            <div className="text-sm font-bold text-white">{legacyMigration.subjectsCount}</div>
            <div className="text-[11px] text-[#7D869E]">Subjects</div>
          </div>
          <div>
            <div className="text-sm font-bold text-white">{legacyMigration.topicsCount}</div>
            <div className="text-[11px] text-[#7D869E]">Topics</div>
          </div>
          <div>
            <div className="text-sm font-bold text-white">{legacyMigration.sessionsCount}</div>
            <div className="text-[11px] text-[#7D869E]">Study Sessions</div>
          </div>
          <div>
            <div className="text-sm font-bold text-white">{legacyMigration.revisionsCount}</div>
            <div className="text-[11px] text-[#7D869E]">Revisions</div>
          </div>
          <div>
            <div className="text-sm font-bold text-white">{legacyMigration.examsCount}</div>
            <div className="text-[11px] text-[#7D869E]">Exams</div>
          </div>
          <div>
            <div className="text-sm font-bold text-white">{legacyMigration.notesCount}</div>
            <div className="text-[11px] text-[#7D869E]">Saved Notes</div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-[11px] text-[#8C95AD]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Duplicate-safe UUID migration: your records stay private to your account and sync across
            Windows &amp; Android.
          </span>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={migrating}
            onClick={handleSkip}
            className="rounded-xl border border-[#2B3348] bg-[#161A27] px-4 py-2 text-xs font-medium text-[#CBD2E3] hover:text-white disabled:opacity-50"
          >
            Start Fresh (Skip)
          </button>
          <button
            type="button"
            disabled={migrating}
            onClick={handleMigrate}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C5CFC] to-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            {migrating ? 'Migrating & Syncing...' : 'Migrate & Sync to My Account'}
          </button>
        </div>
      </div>
    </div>
  );
}
