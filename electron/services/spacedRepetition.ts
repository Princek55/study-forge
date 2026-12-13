import { DatabaseSync } from 'node:sqlite';
import { RevisionItem, RevisionSource } from '../../shared/types';
import { addDaysLocal, diffDaysLocal, toLocalDateString } from '../../shared/dateUtils';
import { withTransaction } from '../db/connection';

/**
 * Spaced Repetition Engine:
 * - Revision 1: +3 days after topic completion
 * - Revision 2: +7 days after Revision 1
 * - Revision 3: +30 days after Revision 2
 * Never silently skips overdue revisions.
 */
export class SpacedRepetitionService {
  constructor(private readonly db: DatabaseSync) {}

  /**
   * Marks a topic as completed (if not already) and generates the 3-step spaced repetition schedule
   * (Rev 1: +3d, Rev 2: +7d after Rev 1, Rev 3: +30d after Rev 2) when none exist yet.
   */
  completeTopicAndScheduleRevisions(
    topicId: number,
    completionDate: string = toLocalDateString()
  ): RevisionItem[] {
    return withTransaction(this.db, () => {
      const topic = this.db
        .prepare('SELECT id, subject_id, status FROM topics WHERE id = ?')
        .get(topicId) as { id: number; subject_id: number; status: string } | undefined;

      if (!topic) {
        throw new Error(`Topic ${topicId} not found`);
      }

      const now = new Date().toISOString();
      this.db
        .prepare(
          `UPDATE topics
           SET status = 'completed', completed_at = COALESCE(completed_at, ?), updated_at = ?
           WHERE id = ?`
        )
        .run(now, now, topicId);

      // Update any planned study_plans for today/past to completed
      this.db
        .prepare(
          `UPDATE study_plans
           SET status = 'completed'
           WHERE topic_id = ? AND status IN ('planned', 'missed')`
        )
        .run(topicId);

      // Idempotent: do not duplicate initial spaced repetition schedule if already created
      const existingCount = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM revisions
           WHERE topic_id = ? AND source = 'spaced_repetition'`
        )
        .get(topicId) as { cnt: number };

      if (Number(existingCount.cnt) === 0) {
        const rev1Date = addDaysLocal(completionDate, 3);
        const rev2Date = addDaysLocal(rev1Date, 7);
        const rev3Date = addDaysLocal(rev2Date, 30);

        const insertStmt = this.db.prepare(
          `INSERT INTO revisions (
             topic_id, subject_id, revision_number, scheduled_date, original_scheduled_date,
             status, completed_at, rescheduled_count, source
           ) VALUES (?, ?, ?, ?, ?, 'pending', NULL, 0, 'spaced_repetition')`
        );

        insertStmt.run(topicId, topic.subject_id, 1, rev1Date, rev1Date);
        insertStmt.run(topicId, topic.subject_id, 2, rev2Date, rev2Date);
        insertStmt.run(topicId, topic.subject_id, 3, rev3Date, rev3Date);
      }

      return this.listRevisionsForTopic(topicId, completionDate);
    });
  }

  /**
   * Adds an extra targeted revision (e.g. from weak Active Recall performance or Exam Prep).
   */
  scheduleTargetedRevision(
    topicId: number,
    scheduledDate: string,
    source: RevisionSource
  ): RevisionItem {
    const topic = this.db
      .prepare('SELECT id, subject_id FROM topics WHERE id = ?')
      .get(topicId) as { id: number; subject_id: number } | undefined;
    if (!topic) throw new Error(`Topic ${topicId} not found`);

    // Avoid duplicate pending revision on same date
    const existing = this.db
      .prepare(
        `SELECT id FROM revisions
         WHERE topic_id = ? AND scheduled_date = ? AND status = 'pending'`
      )
      .get(topicId, scheduledDate) as { id: number } | undefined;

    if (existing) {
      return this.getRevisionById(existing.id)!;
    }

    const maxRev = this.db
      .prepare('SELECT COALESCE(MAX(revision_number), 0) AS max_num FROM revisions WHERE topic_id = ?')
      .get(topicId) as { max_num: number };

    const res = this.db
      .prepare(
        `INSERT INTO revisions (
           topic_id, subject_id, revision_number, scheduled_date, original_scheduled_date,
           status, completed_at, rescheduled_count, source
         ) VALUES (?, ?, ?, ?, ?, 'pending', NULL, 0, ?)`
      )
      .run(topicId, topic.subject_id, Number(maxRev.max_num) + 1, scheduledDate, scheduledDate, source);

    return this.getRevisionById(Number(res.lastInsertRowid))!;
  }

  /**
   * Lists all revisions classified accurately into overdue, due_today, upcoming, and completed.
   * Overdue revisions are NEVER skipped or auto-closed.
   */
  listRevisions(today: string = toLocalDateString()): RevisionItem[] {
    const rows = this.db
      .prepare(
        `SELECT r.*, t.title AS topic_title, s.name AS subject_name, s.color AS subject_color
         FROM revisions r
         JOIN topics t ON t.id = r.topic_id
         JOIN subjects s ON s.id = r.subject_id
         ORDER BY
           CASE WHEN r.status = 'pending' AND r.scheduled_date < ? THEN 0
                WHEN r.status = 'pending' AND r.scheduled_date = ? THEN 1
                WHEN r.status = 'pending' THEN 2
                ELSE 3 END ASC,
           r.scheduled_date ASC,
           r.revision_number ASC`
      )
      .all(today, today) as Array<Record<string, unknown>>;

    return rows.map((row) => this.mapRevision(row, today));
  }

  listRevisionsForTopic(topicId: number, today: string = toLocalDateString()): RevisionItem[] {
    const rows = this.db
      .prepare(
        `SELECT r.*, t.title AS topic_title, s.name AS subject_name, s.color AS subject_color
         FROM revisions r
         JOIN topics t ON t.id = r.topic_id
         JOIN subjects s ON s.id = r.subject_id
         WHERE r.topic_id = ?
         ORDER BY r.revision_number ASC`
      )
      .all(topicId) as Array<Record<string, unknown>>;
    return rows.map((row) => this.mapRevision(row, today));
  }

  getRevisionById(id: number, today: string = toLocalDateString()): RevisionItem | null {
    const row = this.db
      .prepare(
        `SELECT r.*, t.title AS topic_title, s.name AS subject_name, s.color AS subject_color
         FROM revisions r
         JOIN topics t ON t.id = r.topic_id
         JOIN subjects s ON s.id = r.subject_id
         WHERE r.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapRevision(row, today) : null;
  }

  getOverdueCount(today: string = toLocalDateString()): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM revisions WHERE status = 'pending' AND scheduled_date < ?")
      .get(today) as { cnt: number };
    return Number(row.cnt ?? 0);
  }

  getDueTodayCount(today: string = toLocalDateString()): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM revisions WHERE status = 'pending' AND scheduled_date = ?")
      .get(today) as { cnt: number };
    return Number(row.cnt ?? 0);
  }

  /**
   * Marks a revision completed. If completed later than scheduled, adjusts subsequent pending
   * spaced-repetition milestones (+7d after Rev 1, +30d after Rev 2) if they would fall earlier.
   */
  completeRevision(
    revisionId: number,
    confidenceRating?: number,
    completionDate: string = toLocalDateString()
  ): RevisionItem {
    return withTransaction(this.db, () => {
      const rev = this.getRevisionById(revisionId, completionDate);
      if (!rev) throw new Error(`Revision ${revisionId} not found`);

      const now = new Date().toISOString();
      this.db
        .prepare(
          `UPDATE revisions
           SET status = 'completed', completed_at = ?, confidence_rating = ?
           WHERE id = ?`
        )
        .run(now, confidenceRating ?? null, revisionId);

      // Maintain minimum spacing (+7d after Rev1, +30d after Rev2) if completed late
      if (rev.source === 'spaced_repetition') {
        const subsequent = this.db
          .prepare(
            `SELECT id, revision_number, scheduled_date
             FROM revisions
             WHERE topic_id = ? AND source = 'spaced_repetition' AND status = 'pending' AND revision_number > ?
             ORDER BY revision_number ASC`
          )
          .all(rev.topicId, rev.revisionNumber) as Array<{
          id: number;
          revision_number: number;
          scheduled_date: string;
        }>;

        let anchorDate = completionDate;
        let prevNum = rev.revisionNumber;
        for (const next of subsequent) {
          const gap = prevNum === 1 && next.revision_number === 2 ? 7 : 30;
          const minNextDate = addDaysLocal(anchorDate, gap);
          if (next.scheduled_date < minNextDate) {
            this.db
              .prepare('UPDATE revisions SET scheduled_date = ? WHERE id = ?')
              .run(minNextDate, next.id);
            anchorDate = minNextDate;
          } else {
            anchorDate = next.scheduled_date;
          }
          prevNum = next.revision_number;
        }
      }

      return this.getRevisionById(revisionId, completionDate)!;
    });
  }

  /**
   * Reschedules a missed or pending revision to a new calendar date, preserving original_scheduled_date
   * and incrementing rescheduled_count. Optionally shifts subsequent pending revisions to preserve spacing.
   */
  rescheduleRevision(
    revisionId: number,
    newDate: string,
    shiftSubsequent: boolean = true,
    today: string = toLocalDateString()
  ): RevisionItem {
    return withTransaction(this.db, () => {
      const rev = this.getRevisionById(revisionId, today);
      if (!rev) throw new Error(`Revision ${revisionId} not found`);
      if (rev.status === 'completed') {
        throw new Error('Cannot reschedule a completed revision');
      }

      this.db
        .prepare(
          `UPDATE revisions
           SET scheduled_date = ?, rescheduled_count = rescheduled_count + 1
           WHERE id = ?`
        )
        .run(newDate, revisionId);

      if (shiftSubsequent && rev.source === 'spaced_repetition') {
        const subsequent = this.db
          .prepare(
            `SELECT id, revision_number, scheduled_date
             FROM revisions
             WHERE topic_id = ? AND source = 'spaced_repetition' AND status = 'pending' AND revision_number > ?
             ORDER BY revision_number ASC`
          )
          .all(rev.topicId, rev.revisionNumber) as Array<{
          id: number;
          revision_number: number;
          scheduled_date: string;
        }>;

        let anchorDate = newDate;
        let prevNum = rev.revisionNumber;
        for (const next of subsequent) {
          const gap = prevNum === 1 && next.revision_number === 2 ? 7 : 30;
          const shiftedDate = addDaysLocal(anchorDate, gap);
          this.db
            .prepare('UPDATE revisions SET scheduled_date = ? WHERE id = ?')
            .run(shiftedDate, next.id);
          anchorDate = shiftedDate;
          prevNum = next.revision_number;
        }
      }

      return this.getRevisionById(revisionId, today)!;
    });
  }

  private mapRevision(row: Record<string, unknown>, today: string): RevisionItem {
    const status = String(row.status) as RevisionItem['status'];
    const scheduledDate = String(row.scheduled_date);
    const daysOverdue = status === 'pending' && scheduledDate < today ? diffDaysLocal(scheduledDate, today) : 0;

    let bucket: RevisionItem['bucket'];
    if (status === 'completed') {
      bucket = 'completed';
    } else if (scheduledDate < today) {
      bucket = 'overdue';
    } else if (scheduledDate === today) {
      bucket = 'due_today';
    } else {
      bucket = 'upcoming';
    }

    return {
      id: Number(row.id),
      topicId: Number(row.topic_id),
      subjectId: Number(row.subject_id),
      topicTitle: String(row.topic_title),
      subjectName: String(row.subject_name),
      subjectColor: String(row.subject_color),
      revisionNumber: Number(row.revision_number),
      scheduledDate,
      originalScheduledDate: String(row.original_scheduled_date),
      status,
      completedAt: row.completed_at ? String(row.completed_at) : null,
      rescheduledCount: Number(row.rescheduled_count ?? 0),
      confidenceRating: row.confidence_rating !== null ? Number(row.confidence_rating) : null,
      source: String(row.source) as RevisionItem['source'],
      daysOverdue,
      bucket,
    };
  }
}
