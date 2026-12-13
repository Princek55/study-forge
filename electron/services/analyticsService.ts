import { DatabaseSync } from 'node:sqlite';
import {
  DashboardSummary,
  DayInspectorDetail,
  HeatmapDay,
  WeeklyReportMetrics,
} from '../../shared/types';
import { addDaysLocal, getWeekBoundsLocal, toLocalDateString } from '../../shared/dateUtils';
import { SettingsRepository } from '../db/repositories/settingsRepo';
import { mapTopic, StudyRepository } from '../db/repositories/studyRepo';
import { SpacedRepetitionService } from './spacedRepetition';

export class AnalyticsService {
  constructor(
    private readonly db: DatabaseSync,
    private readonly studyRepo: StudyRepository,
    private readonly settingsRepo: SettingsRepository,
    private readonly srs: SpacedRepetitionService
  ) {}

  getDashboardSummary(today: string = toLocalDateString()): DashboardSummary {
    const settings = this.settingsRepo.getAll();
    const { weekStart, weekEnd, days } = getWeekBoundsLocal(today);

    const allTopics = this.studyRepo.listTopics(undefined, today);
    const todayPlans = this.studyRepo.listStudyPlansForRange(today, today);
    const plannedTopicIds = new Set(todayPlans.map((p) => p.topicId));

    const todayTopics = allTopics.filter(
      (t) =>
        plannedTopicIds.has(t.id) ||
        t.plannedDate === today ||
        t.deadlineDate === today ||
        (t.status !== 'completed' && t.deadlineDate !== null && t.deadlineDate < today)
    );

    const completedTopicsCount = allTopics.filter((t) => t.status === 'completed').length;
    const pendingTopicsCount = allTopics.filter((t) => t.status !== 'completed').length;
    const overdueTopicsCount = allTopics.filter((t) => t.isOverdue).length;

    const todaySecRow = this.db
      .prepare('SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM study_sessions WHERE study_date = ?')
      .get(today) as { sec: number };
    const weekSecRow = this.db
      .prepare('SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM study_sessions WHERE study_date BETWEEN ? AND ?')
      .get(weekStart, weekEnd) as { sec: number };
    const allSecRow = this.db
      .prepare('SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM study_sessions')
      .get() as { sec: number };

    const allRevisions = this.srs.listRevisions(today);
    const overdueRevisionsCount = allRevisions.filter((r) => r.bucket === 'overdue').length;
    const dueTodayRevisionsCount = allRevisions.filter((r) => r.bucket === 'due_today').length;
    const upcomingRevisions = allRevisions.filter((r) => r.status === 'pending').slice(0, 8);

    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weeklyProgress = days.map((dateStr, idx) => {
      const secRow = this.db
        .prepare('SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM study_sessions WHERE study_date = ?')
        .get(dateStr) as { sec: number };
      const compRow = this.db
        .prepare("SELECT COUNT(*) AS cnt FROM topics WHERE status = 'completed' AND substr(completed_at, 1, 10) = ?")
        .get(dateStr) as { cnt: number };
      return {
        date: dateStr,
        label: dayLabels[idx] ?? dateStr.slice(5),
        studyMinutes: Math.round(Number(secRow.sec) / 60),
        completedTopics: Number(compRow.cnt),
        goalMinutes: settings.dailyGoalMinutes,
      };
    });

    const streaks = this.computeStreaks(today);
    const subjectProgress = this.studyRepo.listSubjectsWithStats(today);
    const upcomingExams = this.studyRepo
      .listExams(today)
      .filter((e) => e.daysRemaining >= 0)
      .slice(0, 5);

    return {
      todayDate: today,
      todayTopics,
      todayPlans,
      completedTopicsCount,
      pendingTopicsCount,
      overdueTopicsCount,
      totalStudyMinutesToday: Math.round(Number(todaySecRow.sec) / 60),
      totalStudyMinutesWeek: Math.round(Number(weekSecRow.sec) / 60),
      totalStudyMinutesAllTime: Math.round(Number(allSecRow.sec) / 60),
      dailyGoalMinutes: settings.dailyGoalMinutes,
      dailyGoalTopics: settings.dailyGoalTopics,
      upcomingRevisions,
      overdueRevisionsCount,
      dueTodayRevisionsCount,
      weeklyProgress,
      subjectProgress,
      currentStreak: streaks.currentStreak,
      longestStreak: streaks.longestStreak,
      upcomingExams,
    };
  }

  /**
   * Builds a rolling 365-day (or N-day) GitHub-style study consistency heatmap.
   */
  getConsistencyHeatmap(daysCount: number = 364, endDate: string = toLocalDateString()): HeatmapDay[] {
    const startDate = addDaysLocal(endDate, -(daysCount - 1));

    const sessionRows = this.db
      .prepare(
        `SELECT study_date, COALESCE(SUM(duration_seconds), 0) AS sec, COUNT(*) AS cnt
         FROM study_sessions
         WHERE study_date BETWEEN ? AND ?
         GROUP BY study_date`
      )
      .all(startDate, endDate) as Array<{ study_date: string; sec: number; cnt: number }>;

    const topicRows = this.db
      .prepare(
        `SELECT substr(completed_at, 1, 10) AS d, COUNT(*) AS cnt
         FROM topics
         WHERE status = 'completed' AND completed_at IS NOT NULL AND substr(completed_at, 1, 10) BETWEEN ? AND ?
         GROUP BY d`
      )
      .all(startDate, endDate) as Array<{ d: string; cnt: number }>;

    const revRows = this.db
      .prepare(
        `SELECT substr(completed_at, 1, 10) AS d, COUNT(*) AS cnt
         FROM revisions
         WHERE status = 'completed' AND completed_at IS NOT NULL AND substr(completed_at, 1, 10) BETWEEN ? AND ?
         GROUP BY d`
      )
      .all(startDate, endDate) as Array<{ d: string; cnt: number }>;

    const sessionMap = new Map(sessionRows.map((r) => [r.study_date, { minutes: Math.round(r.sec / 60), count: r.cnt }]));
    const topicMap = new Map(topicRows.map((r) => [r.d, Number(r.cnt)]));
    const revMap = new Map(revRows.map((r) => [r.d, Number(r.cnt)]));

    const days: HeatmapDay[] = [];
    for (let i = 0; i < daysCount; i++) {
      const date = addDaysLocal(startDate, i);
      const sess = sessionMap.get(date);
      const studyMinutes = sess?.minutes ?? 0;
      const sessionsCount = sess?.count ?? 0;
      const topicsCompleted = topicMap.get(date) ?? 0;
      const revisionsCompleted = revMap.get(date) ?? 0;

      const activityScore = studyMinutes + topicsCompleted * 20 + revisionsCompleted * 15;
      let level: HeatmapDay['level'] = 0;
      if (activityScore > 0 && activityScore < 30) level = 1;
      else if (activityScore >= 30 && activityScore < 90) level = 2;
      else if (activityScore >= 90 && activityScore < 180) level = 3;
      else if (activityScore >= 180) level = 4;

      days.push({
        date,
        studyMinutes,
        sessionsCount,
        topicsCompleted,
        revisionsCompleted,
        level,
      });
    }

    return days;
  }

  getDayInspectorDetail(date: string): DayInspectorDetail {
    const sessionsRows = this.db
      .prepare(
        `SELECT ss.*, t.title AS topic_title, s.name AS subject_name
         FROM study_sessions ss
         LEFT JOIN topics t ON t.id = ss.topic_id
         LEFT JOIN subjects s ON s.id = ss.subject_id
         WHERE ss.study_date = ?
         ORDER BY ss.started_at DESC`
      )
      .all(date) as Array<Record<string, unknown>>;

    const sessions = sessionsRows.map((r) => ({
      id: Number(r.id),
      topicId: r.topic_id !== null ? Number(r.topic_id) : null,
      topicTitle: r.topic_title ? String(r.topic_title) : null,
      subjectId: r.subject_id !== null ? Number(r.subject_id) : null,
      subjectName: r.subject_name ? String(r.subject_name) : null,
      sessionType: String(r.session_type) as DayInspectorDetail['sessions'][number]['sessionType'],
      startedAt: String(r.started_at),
      endedAt: String(r.ended_at),
      durationSeconds: Number(r.duration_seconds),
      completedTopic: Boolean(r.completed_topic),
      studyDate: String(r.study_date),
    }));

    const topicRows = this.db
      .prepare(
        `SELECT t.*, s.name AS subject_name, s.color AS subject_color
         FROM topics t
         JOIN subjects s ON s.id = t.subject_id
         WHERE t.status = 'completed' AND substr(t.completed_at, 1, 10) = ?`
      )
      .all(date) as Array<Record<string, unknown>>;

    const completedTopics = topicRows.map((r) => mapTopic(r, date));
    const completedRevisions = this.srs
      .listRevisions(date)
      .filter((r) => r.status === 'completed' && r.completedAt?.slice(0, 10) === date);

    const studyMinutes = Math.round(
      sessions.reduce((acc, s) => acc + s.durationSeconds, 0) / 60
    );

    return {
      date,
      studyMinutes,
      sessions,
      completedTopics,
      completedRevisions,
    };
  }

  computeStreaks(today: string = toLocalDateString()): { currentStreak: number; longestStreak: number } {
    const activeDatesRows = this.db
      .prepare(
        `SELECT DISTINCT study_date AS d FROM study_sessions WHERE duration_seconds >= 60
         UNION
         SELECT DISTINCT substr(completed_at, 1, 10) AS d FROM topics WHERE status = 'completed' AND completed_at IS NOT NULL
         UNION
         SELECT DISTINCT substr(completed_at, 1, 10) AS d FROM revisions WHERE status = 'completed' AND completed_at IS NOT NULL
         ORDER BY d ASC`
      )
      .all() as Array<{ d: string }>;

    const activeSet = new Set(activeDatesRows.map((r) => r.d).filter(Boolean));
    if (activeSet.size === 0) return { currentStreak: 0, longestStreak: 0 };

    // Current streak: consecutive days ending today or yesterday
    let currentStreak = 0;
    let cursor = activeSet.has(today) ? today : addDaysLocal(today, -1);
    while (activeSet.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysLocal(cursor, -1);
    }

    // Longest streak across all recorded dates
    const sorted = Array.from(activeSet).sort();
    let longestStreak = 0;
    let run = 0;
    let prevDate: string | null = null;
    for (const d of sorted) {
      if (prevDate && addDaysLocal(prevDate, 1) === d) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > longestStreak) longestStreak = run;
      prevDate = d;
    }

    return { currentStreak, longestStreak };
  }

  computeWeeklyMetrics(referenceDate: string = toLocalDateString()): WeeklyReportMetrics {
    const { weekStart, weekEnd } = getWeekBoundsLocal(referenceDate);
    const settings = this.settingsRepo.getAll();

    const totalSecRow = this.db
      .prepare('SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM study_sessions WHERE study_date BETWEEN ? AND ?')
      .get(weekStart, weekEnd) as { sec: number };
    const totalStudyMinutes = Math.round(Number(totalSecRow.sec) / 60);

    const plannedRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM study_plans WHERE scheduled_date BETWEEN ? AND ?')
      .get(weekStart, weekEnd) as { cnt: number };
    const completedRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM topics WHERE status = 'completed' AND substr(completed_at, 1, 10) BETWEEN ? AND ?")
      .get(weekStart, weekEnd) as { cnt: number };
    const missedRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM study_plans WHERE scheduled_date BETWEEN ? AND ? AND status = 'missed'")
      .get(weekStart, weekEnd) as { cnt: number };

    const revDueRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM revisions WHERE scheduled_date BETWEEN ? AND ?')
      .get(weekStart, weekEnd) as { cnt: number };
    const revDoneRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM revisions WHERE status = 'completed' AND substr(completed_at, 1, 10) BETWEEN ? AND ?")
      .get(weekStart, weekEnd) as { cnt: number };

    const revisionTotalDue = Number(revDueRow.cnt);
    const revisionCompletedCount = Number(revDoneRow.cnt);
    const revisionCompletionRate =
      revisionTotalDue > 0 ? Math.min(100, Math.round((revisionCompletedCount / revisionTotalDue) * 100)) : 100;

    const quizRow = this.db
      .prepare(
        `SELECT COUNT(*) AS attempted, COALESCE(AVG(is_correct) * 100, 0) AS acc
         FROM quiz_questions
         WHERE answered_at IS NOT NULL AND substr(answered_at, 1, 10) BETWEEN ? AND ?`
      )
      .get(weekStart, weekEnd) as { attempted: number; acc: number };

    const subjects = this.studyRepo.listSubjectsWithStats(weekEnd);
    const subjectBreakdown = subjects.map((s) => {
      const subSec = this.db
        .prepare('SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM study_sessions WHERE subject_id = ? AND study_date BETWEEN ? AND ?')
        .get(s.id, weekStart, weekEnd) as { sec: number };
      const subComp = this.db
        .prepare("SELECT COUNT(*) AS cnt FROM topics WHERE subject_id = ? AND status = 'completed' AND substr(completed_at, 1, 10) BETWEEN ? AND ?")
        .get(s.id, weekStart, weekEnd) as { cnt: number };
      return {
        subjectId: s.id,
        subjectName: s.name,
        color: s.color,
        studyMinutes: Math.round(Number(subSec.sec) / 60),
        completedTopics: Number(subComp.cnt),
        totalTopics: s.totalTopics,
      };
    });

    const weakSubjects = subjects
      .filter((s) => s.overdueTopics > 0 || s.overdueRevisions > 0 || (s.totalTopics > 0 && s.progressPercent < 40))
      .map((s) => ({
        subjectName: s.name,
        reason: `${s.overdueTopics} overdue topics, ${s.overdueRevisions} overdue revisions, ${s.progressPercent}% complete`,
      }));

    const missedGoals: string[] = [];
    const weeklyTargetMinutes = settings.dailyGoalMinutes * 7;
    if (totalStudyMinutes < weeklyTargetMinutes) {
      missedGoals.push(`Study hours: ${Math.round((totalStudyMinutes / 60) * 10) / 10}h / ${Math.round((weeklyTargetMinutes / 60) * 10) / 10}h weekly goal`);
    }
    if (Number(missedRow.cnt) > 0) {
      missedGoals.push(`${Number(missedRow.cnt)} missed planned study topic(s)`);
    }
    const overdueCount = this.srs.getOverdueCount(weekEnd);
    if (overdueCount > 0) {
      missedGoals.push(`${overdueCount} pending overdue revision(s) require attention`);
    }

    return {
      weekStartDate: weekStart,
      weekEndDate: weekEnd,
      totalStudyMinutes,
      plannedTopicsCount: Number(plannedRow.cnt),
      completedTopicsCount: Number(completedRow.cnt),
      missedTopicsCount: Number(missedRow.cnt),
      revisionTotalDue,
      revisionCompletedCount,
      revisionCompletionRate,
      quizAttemptedCount: Number(quizRow.attempted),
      quizAccuracyPercent: Math.round(Number(quizRow.acc)),
      weakSubjects,
      subjectBreakdown,
      missedGoals,
    };
  }
}
