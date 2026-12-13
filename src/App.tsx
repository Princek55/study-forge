import { useEffect } from 'react';
import { X } from 'lucide-react';
import { GlobalSearchModal } from '@/components/layout/GlobalSearchModal';
import { Sidebar } from '@/components/layout/Sidebar';
import { MiniTimerBar } from '@/components/timer/MiniTimerBar';
import { TimerExpiredModal } from '@/components/timer/TimerExpiredModal';
import { ActiveRecallPage } from '@/pages/ActiveRecallPage';
import { AiAssistantPage } from '@/pages/AiAssistantPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ExamPlannerPage } from '@/pages/ExamPlannerPage';
import { FocusModePage } from '@/pages/FocusModePage';
import { RevisionCenterPage } from '@/pages/RevisionCenterPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { SubjectsPage } from '@/pages/SubjectsPage';
import { TodayStudyPage } from '@/pages/TodayStudyPage';
import { WeeklyPlannerPage } from '@/pages/WeeklyPlannerPage';
import { useAppStore } from '@/stores/useAppStore';

export function App() {
  const {
    activeSection,
    setActiveTimer,
    setExpiredModalOpen,
    setRevisionBadges,
    setSettings,
    toasts,
    dismissToast,
  } = useAppStore();

  useEffect(() => {
    // Hydrate initial persisted timer state, settings, and overdue revision badges
    void window.studyforge.getTimerState().then((timer) => {
      setActiveTimer(timer);
      if (timer.status === 'expired' && timer.remainingSeconds === 0) {
        setExpiredModalOpen(true);
      }
    });
    void window.studyforge.getSettings().then(setSettings);
    void window.studyforge.getDashboardSummary().then((summary) => {
      setRevisionBadges(summary.overdueRevisionsCount, summary.dueTodayRevisionsCount);
    });

    const offUpdate = window.studyforge.onTimerUpdate((state) => {
      setActiveTimer(state);
    });
    const offExpired = window.studyforge.onTimerExpired((state) => {
      setActiveTimer(state);
      setExpiredModalOpen(true);
    });

    return () => {
      offUpdate();
      offExpired();
    };
  }, [setActiveTimer, setExpiredModalOpen, setRevisionBadges, setSettings]);

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardPage />;
      case 'subjects':
        return <SubjectsPage />;
      case 'today':
        return <TodayStudyPage />;
      case 'weekly':
        return <WeeklyPlannerPage />;
      case 'revisions':
        return <RevisionCenterPage />;
      case 'focus':
        return <FocusModePage />;
      case 'ai':
        return <AiAssistantPage />;
      case 'recall':
        return <ActiveRecallPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'exams':
        return <ExamPlannerPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0C0E14] text-[#E6E8F0]">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <MiniTimerBar />
        <main className="flex-1 overflow-y-auto px-7 py-6">{renderSection()}</main>
      </div>

      <GlobalSearchModal />
      <TimerExpiredModal />

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div className="fixed right-5 bottom-5 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 text-xs shadow-xl ${
                t.kind === 'error'
                  ? 'border-rose-500/40 bg-[#1F141A] text-rose-200'
                  : t.kind === 'success'
                  ? 'border-emerald-500/40 bg-[#121F1A] text-emerald-200'
                  : 'border-[#3B82F6]/40 bg-[#131926] text-[#DBEAFE]'
              }`}
            >
              <span>{t.message}</span>
              <button onClick={() => dismissToast(t.id)} className="opacity-70 hover:opacity-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
