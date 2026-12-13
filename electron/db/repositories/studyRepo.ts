import { DatabaseSync } from 'node:sqlite';
import {
  ExamItem,
  GlobalSearchResult,
  StudyPlanItem,
  StudySession,
  Subject,
  SubjectWithStats,
  Topic,
  TopicNote,
} from '../../../shared/types';
import { diffDaysLocal, toLocalDateString } from '../../../shared/dateUtils';
import { withTransaction } from '../connection';

function mapSubject(row: Record<string, unknown>): Subject {
  return {
    id: Number(row.id),
    name: String(row.name),
    color: String(row.color),
    icon: String(row.icon),
    description: String(row.description ?? ''),
    targetWeeklyMinutes: Number(row.target_weekly_minutes ?? 300),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapTopic(row: Record<string, unknown>, today: string = toLocalDateString()): Topic {
  const status = String(row.status) as Topic['status'];
  const deadlineDate = row.deadline_date ? String(row.deadline_date) : null;
  const isOverdue = Boolean(status !== 'completed' && deadlineDate && deadlineDate < today);
  return {
    id: Number(row.id),
    subjectId: Number(row.subject_id),
    subjectName: row.subject_name !== undefined ? String(row.subject_name) : undefined,
    subjectColor: row.subject_color !== undefined ? String(row.subject_color) : undefined,
    title: String(row.title),
    description: String(row.description ?? ''),
    priority: String(row.priority) as Topic['priority'],
    status,
    estimatedMinutes: Number(row.estimated_minutes),
    actualMinutes: Number(row.actual_minutes),
    deadlineDate,
    plannedDate: row.planned_date ? String(row.planned_date) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    isOverdue,
  };
}

export class StudyRepository {
  constructor(private readonly db: DatabaseSync) {}

  // ---------------- SUBJECTS ----------------

  listSubjectsWithStats(today: string = toLocalDateString()): SubjectWithStats[] {
    const subjects = this.db
      .prepare('SELECT * FROM subjects ORDER BY name COLLATE NOCASE ASC')
      .all() as Array<Record<string, unknown>>;

    return subjects.map((row) => {
      const base = mapSubject(row);
      const topicAgg = this.db
        .prepare(
          `SELECT
            COUNT(*) AS total_topics,
            SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_topics,
            SUM(CASE WHEN status != 'completed' THEN 1 ELSE 0 END) AS pending_topics,
            SUM(CASE WHEN status != 'completed' AND deadline_date IS NOT NULL AND deadline_date < ? THEN 1 ELSE 0 END) AS overdue_topics,
            COALESCE(SUM(estimated_minutes), 0) AS estimated_minutes,
            COALESCE(SUM(actual_minutes), 0) AS actual_minutes
          FROM topics WHERE subject_id = ?`
        )
        .get(today, base.id) as Record<string, unknown>;

      const revAgg = this.db
        .prepare(
          `SELECT COUNT(*) AS overdue_revisions
           FROM revisions
           WHERE subject_id = ? AND status = 'pending' AND scheduled_date < ?`
        )
        .get(base.id, today) as Record<string, unknown>;

      const totalTopics = Number(topicAgg.total_topics ?? 0);
      const completedTopics = Number(topicAgg.completed_topics ?? 0);
      const progressPercent = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

      return {
        ...base,
        totalTopics,
        completedTopics,
        pendingTopics: Number(topicAgg.pending_topics ?? 0),
        overdueTopics: Number(topicAgg.overdue_topics ?? 0),
        estimatedMinutes: Number(topicAgg.estimated_minutes ?? 0),
        actualMinutes: Number(topicAgg.actual_minutes ?? 0),
        overdueRevisions: Number(revAgg.overdue_revisions ?? 0),
        progressPercent,
      };
    });
  }

  getSubjectById(id: number): Subject | null {
    const row = this.db.prepare('SELECT * FROM subjects WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapSubject(row) : null;
  }

  upsertSubject(input: {
    id?: number;
    name: string;
    color: string;
    icon: string;
    description: string;
    targetWeeklyMinutes: number;
  }): Subject {
    const now = new Date().toISOString();
    if (input.id) {
      this.db
        .prepare(
          `UPDATE subjects
           SET name = ?, color = ?, icon = ?, description = ?, target_weekly_minutes = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(input.name, input.color, input.icon, input.description, input.targetWeeklyMinutes, now, input.id);
      const updated = this.getSubjectById(input.id);
      if (!updated) throw new Error(`Subject ${input.id} not found`);
      return updated;
    }

    const res = this.db
      .prepare(
        `INSERT INTO subjects (name, color, icon, description, target_weekly_minutes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(input.name, input.color, input.icon, input.description, input.targetWeeklyMinutes, now, now);
    const created = this.getSubjectById(Number(res.lastInsertRowid));
    if (!created) throw new Error('Failed to create subject');
    return created;
  }

  deleteSubject(id: number): void {
    this.db.prepare('DELETE FROM subjects WHERE id = ?').run(id);
  }

  // ---------------- TOPICS ----------------

  listTopics(filters?: { subjectId?: number; status?: Topic['status'] }, today: string = toLocalDateString()): Topic[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.subjectId !== undefined) {
      clauses.push('t.subject_id = ?');
      params.push(filters.subjectId);
    }
    if (filters?.status !== undefined) {
      clauses.push('t.status = ?');
      params.push(filters.status);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT t.*, s.name AS subject_name, s.color AS subject_color
         FROM topics t
         JOIN subjects s ON s.id = t.subject_id
         ${whereSql}
         ORDER BY
           CASE t.status WHEN 'completed' THEN 1 ELSE 0 END ASC,
           CASE t.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC,
           t.sort_order ASC,
           t.id ASC`
      )
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((r) => mapTopic(r, today));
  }

  getTopicById(id: number, today: string = toLocalDateString()): Topic | null {
    const row = this.db
      .prepare(
        `SELECT t.*, s.name AS subject_name, s.color AS subject_color
         FROM topics t
         JOIN subjects s ON s.id = t.subject_id
         WHERE t.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapTopic(row, today) : null;
  }

  upsertTopic(input: {
    id?: number;
    subjectId: number;
    title: string;
    description: string;
    priority: Topic['priority'];
    status: Topic['status'];
    estimatedMinutes: number;
    deadlineDate?: string | null;
    plannedDate?: string | null;
  }): Topic {
    const now = new Date().toISOString();
    const today = toLocalDateString();

    if (input.id) {
      const existing = this.getTopicById(input.id);
      if (!existing) throw new Error(`Topic ${input.id} not found`);

      const completedAt =
        input.status === 'completed'
          ? existing.completedAt ?? now
          : null;

      this.db
        .prepare(
          `UPDATE topics
           SET subject_id = ?, title = ?, description = ?, priority = ?, status = ?,
               estimated_minutes = ?, deadline_date = ?, planned_date = ?, completed_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          input.subjectId,
          input.title,
          input.description,
          input.priority,
          input.status,
          input.estimatedMinutes,
          input.deadlineDate ?? null,
          input.plannedDate ?? null,
          completedAt,
          now,
          input.id
        );

      if (input.plannedDate) {
        this.upsertStudyPlan({
          topicId: input.id,
          scheduledDate: input.plannedDate,
          plannedMinutes: input.estimatedMinutes,
          notes: '',
        });
      }

      return this.getTopicById(input.id, today)!;
    }

    const completedAt = input.status === 'completed' ? now : null;
    const maxOrder = this.db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM topics WHERE subject_id = ?')
      .get(input.subjectId) as { max_order: number };

    const res = this.db
      .prepare(
        `INSERT INTO topics (
           subject_id, title, description, priority, status,
           estimated_minutes, actual_minutes, deadline_date, planned_date, completed_at,
           sort_order, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.subjectId,
        input.title,
        input.description,
        input.priority,
        input.status,
        input.estimatedMinutes,
        input.deadlineDate ?? null,
        input.plannedDate ?? null,
        completedAt,
        Number(maxOrder.max_order) + 1,
        now,
        now
      );

    const newId = Number(res.lastInsertRowid);
    if (input.plannedDate) {
      this.upsertStudyPlan({
        topicId: newId,
        scheduledDate: input.plannedDate,
        plannedMinutes: input.estimatedMinutes,
        notes: '',
      });
    }

    return this.getTopicById(newId, today)!;
  }

  reorderTopics(subjectId: number, orderedTopicIds: number[]): void {
    withTransaction(this.db, () => {
      const stmt = this.db.prepare('UPDATE topics SET sort_order = ?, updated_at = ? WHERE id = ? AND subject_id = ?');
      const now = new Date().toISOString();
      orderedTopicIds.forEach((topicId, idx) => {
        stmt.run(idx + 1, now, topicId, subjectId);
      });
    });
  }

  deleteTopic(id: number): void {
    this.db.prepare('DELETE FROM topics WHERE id = ?').run(id);
  }

  // ---------------- STUDY PLANS ----------------

  upsertStudyPlan(input: {
    topicId: number;
    scheduledDate: string;
    plannedMinutes: number;
    notes: string;
  }): StudyPlanItem {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO study_plans (topic_id, scheduled_date, planned_minutes, status, notes, created_at)
         VALUES (?, ?, ?, 'planned', ?, ?)
         ON CONFLICT(topic_id, scheduled_date) DO UPDATE SET
           planned_minutes = excluded.planned_minutes,
           notes = excluded.notes,
           status = 'planned'`
      )
      .run(input.topicId, input.scheduledDate, input.plannedMinutes, input.notes, now);

    this.db
      .prepare('UPDATE topics SET planned_date = ?, updated_at = ? WHERE id = ?')
      .run(input.scheduledDate, now, input.topicId);

    const row = this.db
      .prepare(
        `SELECT sp.*, t.title AS topic_title, t.subject_id, t.priority, t.status AS topic_status,
                t.estimated_minutes, t.actual_minutes, t.deadline_date,
                s.name AS subject_name, s.color AS subject_color
         FROM study_plans sp
         JOIN topics t ON t.id = sp.topic_id
         JOIN subjects s ON s.id = t.subject_id
         WHERE sp.topic_id = ? AND sp.scheduled_date = ?`
      )
      .get(input.topicId, input.scheduledDate) as Record<string, unknown>;

    return this.mapStudyPlan(row);
  }

  listStudyPlansForRange(startDate: string, endDate: string): StudyPlanItem[] {
    const rows = this.db
      .prepare(
        `SELECT sp.*, t.title AS topic_title, t.subject_id, t.priority, t.status AS topic_status,
                t.estimated_minutes, t.actual_minutes, t.deadline_date,
                s.name AS subject_name, s.color AS subject_color
         FROM study_plans sp
         JOIN topics t ON t.id = sp.topic_id
         JOIN subjects s ON s.id = t.subject_id
         WHERE sp.scheduled_date BETWEEN ? AND ?
         ORDER BY sp.scheduled_date ASC,
           CASE t.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC`
      )
      .all(startDate, endDate) as Array<Record<string, unknown>>;

    return rows.map((r) => this.mapStudyPlan(r));
  }

  deleteStudyPlan(planId: number): void {
    this.db.prepare('DELETE FROM study_plans WHERE id = ?').run(planId);
  }

  markPastUnfinishedPlansAsMissed(today: string = toLocalDateString()): number {
    const res = this.db
      .prepare(
        `UPDATE study_plans
         SET status = 'missed'
         WHERE scheduled_date < ?
           AND status = 'planned'
           AND topic_id IN (SELECT id FROM topics WHERE status != 'completed')`
      )
      .run(today);
    return Number(res.changes);
  }

  private mapStudyPlan(row: Record<string, unknown>): StudyPlanItem {
    return {
      id: Number(row.id),
      topicId: Number(row.topic_id),
      topicTitle: String(row.topic_title),
      subjectId: Number(row.subject_id),
      subjectName: String(row.subject_name),
      subjectColor: String(row.subject_color),
      priority: String(row.priority) as StudyPlanItem['priority'],
      topicStatus: String(row.topic_status) as StudyPlanItem['topicStatus'],
      estimatedMinutes: Number(row.estimated_minutes),
      actualMinutes: Number(row.actual_minutes),
      deadlineDate: row.deadline_date ? String(row.deadline_date) : null,
      scheduledDate: String(row.scheduled_date),
      plannedMinutes: Number(row.planned_minutes),
      status: String(row.status) as StudyPlanItem['status'],
      notes: String(row.notes ?? ''),
      createdAt: String(row.created_at),
    };
  }

  // ---------------- STUDY SESSIONS ----------------

  recordStudySession(input: {
    topicId: number | null;
    subjectId: number | null;
    sessionType: StudySession['sessionType'];
    startedAt: string;
    endedAt: string;
    durationSeconds: number;
    completedTopic: boolean;
    studyDate?: string;
  }): StudySession {
    const studyDate = input.studyDate ?? toLocalDateString();
    const res = this.db
      .prepare(
        `INSERT INTO study_sessions (
           topic_id, subject_id, session_type, started_at, ended_at,
           duration_seconds, completed_topic, study_date
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.topicId,
        input.subjectId,
        input.sessionType,
        input.startedAt,
        input.endedAt,
        Math.max(0, Math.round(input.durationSeconds)),
        input.completedTopic ? 1 : 0,
        studyDate
      );

    if (input.topicId && input.durationSeconds > 0) {
      const addMinutes = Math.max(1, Math.round(input.durationSeconds / 60));
      this.db
        .prepare('UPDATE topics SET actual_minutes = actual_minutes + ?, updated_at = ? WHERE id = ?')
        .run(addMinutes, new Date().toISOString(), input.topicId);
    }

    return {
      id: Number(res.lastInsertRowid),
      topicId: input.topicId,
      subjectId: input.subjectId,
      sessionType: input.sessionType,
      startedAt: input.startedAt,
      endedAt: input.endedAt,
      durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
      completedTopic: input.completedTopic,
      studyDate,
    };
  }

  // ---------------- EXAMS ----------------

  listExams(today: string = toLocalDateString()): ExamItem[] {
    const rows = this.db
      .prepare(
        `SELECT e.*, s.name AS subject_name, s.color AS subject_color
         FROM exams e
         JOIN subjects s ON s.id = e.subject_id
         ORDER BY e.exam_date ASC`
      )
      .all() as Array<Record<string, unknown>>;

    return rows.map((row) => {
      const subjectId = Number(row.subject_id);
      const examDate = String(row.exam_date);
      const daysRemaining = diffDaysLocal(today, examDate);

      const topicStats = this.db
        .prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
             SUM(CASE WHEN status != 'completed' THEN 1 ELSE 0 END) AS incomplete
           FROM topics WHERE subject_id = ?`
        )
        .get(subjectId) as { total: number; completed: number | null; incomplete: number | null };

      const overdueRev = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM revisions
           WHERE subject_id = ? AND status = 'pending' AND scheduled_date < ?`
        )
        .get(subjectId, today) as { cnt: number };

      const totalTopicsCount = Number(topicStats.total ?? 0);
      const completedTopicsCount = Number(topicStats.completed ?? 0);
      const incompleteTopicsCount = Number(topicStats.incomplete ?? 0);
      const overdueRevisionsCount = Number(overdueRev.cnt ?? 0);
      const readinessPercent =
        totalTopicsCount > 0 ? Math.round((completedTopicsCount / totalTopicsCount) * 100) : 0;

      const needsAttention =
        daysRemaining >= 0 &&
        ((daysRemaining <= 14 && readinessPercent < 80) || incompleteTopicsCount > 0 || overdueRevisionsCount > 0);

      return {
        id: Number(row.id),
        subjectId,
        subjectName: String(row.subject_name),
        subjectColor: String(row.subject_color),
        examName: String(row.exam_name),
        examDate,
        notes: String(row.notes ?? ''),
        createdAt: String(row.created_at),
        daysRemaining,
        totalTopicsCount,
        completedTopicsCount,
        incompleteTopicsCount,
        overdueRevisionsCount,
        readinessPercent,
        needsAttention,
      };
    });
  }

  upsertExam(input: {
    id?: number;
    subjectId: number;
    examName: string;
    examDate: string;
    notes: string;
  }, today: string = toLocalDateString()): ExamItem {
    const now = new Date().toISOString();
    let examId = input.id;
    if (examId) {
      this.db
        .prepare('UPDATE exams SET subject_id = ?, exam_name = ?, exam_date = ?, notes = ? WHERE id = ?')
        .run(input.subjectId, input.examName, input.examDate, input.notes, examId);
    } else {
      const res = this.db
        .prepare('INSERT INTO exams (subject_id, exam_name, exam_date, notes, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(input.subjectId, input.examName, input.examDate, input.notes, now);
      examId = Number(res.lastInsertRowid);
    }
    const found = this.listExams(today).find((e) => e.id === examId);
    if (!found) throw new Error('Exam save failed');
    return found;
  }

  deleteExam(id: number): void {
    this.db.prepare('DELETE FROM exams WHERE id = ?').run(id);
  }

  // ---------------- TOPIC NOTES ----------------

  saveTopicNote(input: {
    topicId: number | null;
    subjectId: number | null;
    noteType: TopicNote['noteType'];
    language: TopicNote['language'];
    title: string;
    content: string;
  }): TopicNote {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO topic_notes (topic_id, subject_id, note_type, language, title, content, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(input.topicId, input.subjectId, input.noteType, input.language, input.title, input.content, now);
    return {
      id: Number(res.lastInsertRowid),
      topicId: input.topicId,
      subjectId: input.subjectId,
      noteType: input.noteType,
      language: input.language,
      title: input.title,
      content: input.content,
      createdAt: now,
    };
  }

  listTopicNotes(subjectId?: number): TopicNote[] {
    const whereSql = subjectId !== undefined ? 'WHERE n.subject_id = ?' : '';
    const params = subjectId !== undefined ? [subjectId] : [];
    const rows = this.db
      .prepare(
        `SELECT n.*, t.title AS topic_title, s.name AS subject_name
         FROM topic_notes n
         LEFT JOIN topics t ON t.id = n.topic_id
         LEFT JOIN subjects s ON s.id = n.subject_id
         ${whereSql}
         ORDER BY n.created_at DESC`
      )
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: Number(r.id),
      topicId: r.topic_id !== null ? Number(r.topic_id) : null,
      topicTitle: r.topic_title ? String(r.topic_title) : null,
      subjectId: r.subject_id !== null ? Number(r.subject_id) : null,
      subjectName: r.subject_name ? String(r.subject_name) : null,
      noteType: String(r.note_type) as TopicNote['noteType'],
      language: String(r.language) as TopicNote['language'],
      title: String(r.title),
      content: String(r.content),
      createdAt: String(r.created_at),
    }));
  }

  deleteTopicNote(id: number): void {
    this.db.prepare('DELETE FROM topic_notes WHERE id = ?').run(id);
  }

  // ---------------- GLOBAL SEARCH ----------------

  globalSearch(query: string): GlobalSearchResult[] {
    const q = query.trim();
    if (!q) return [];
    const like = `%${q}%`;
    const results: GlobalSearchResult[] = [];

    const subjects = this.db
      .prepare('SELECT id, name, description FROM subjects WHERE name LIKE ? OR description LIKE ? LIMIT 6')
      .all(like, like) as Array<{ id: number; name: string; description: string }>;
    for (const s of subjects) {
      results.push({
        type: 'subject',
        id: Number(s.id),
        title: s.name,
        subtitle: s.description || 'Subject',
        section: 'subjects',
        subjectId: Number(s.id),
      });
    }

    const topics = this.db
      .prepare(
        `SELECT t.id, t.subject_id, t.title, t.status, s.name AS subject_name
         FROM topics t
         JOIN subjects s ON s.id = t.subject_id
         WHERE t.title LIKE ? OR t.description LIKE ?
         LIMIT 10`
      )
      .all(like, like) as Array<{ id: number; subject_id: number; title: string; status: string; subject_name: string }>;
    for (const t of topics) {
      results.push({
        type: 'topic',
        id: Number(t.id),
        title: t.title,
        subtitle: `${t.subject_name} · ${t.status}`,
        section: 'subjects',
        subjectId: Number(t.subject_id),
      });
    }

    const exams = this.db
      .prepare(
        `SELECT e.id, e.subject_id, e.exam_name, e.exam_date, s.name AS subject_name
         FROM exams e
         JOIN subjects s ON s.id = e.subject_id
         WHERE e.exam_name LIKE ? OR s.name LIKE ?
         LIMIT 5`
      )
      .all(like, like) as Array<{ id: number; subject_id: number; exam_name: string; exam_date: string; subject_name: string }>;
    for (const e of exams) {
      results.push({
        type: 'exam',
        id: Number(e.id),
        title: e.exam_name,
        subtitle: `${e.subject_name} · ${e.exam_date}`,
        section: 'exams',
        subjectId: Number(e.subject_id),
      });
    }

    const notes = this.db
      .prepare('SELECT id, subject_id, title, note_type FROM topic_notes WHERE title LIKE ? OR content LIKE ? LIMIT 5')
      .all(like, like) as Array<{ id: number; subject_id: number | null; title: string; note_type: string }>;
    for (const n of notes) {
      results.push({
        type: 'note',
        id: Number(n.id),
        title: n.title,
        subtitle: `Saved ${n.note_type.replace('_', ' ')}`,
        section: 'ai',
        subjectId: n.subject_id !== null ? Number(n.subject_id) : undefined,
      });
    }

    return results;
  }
}
