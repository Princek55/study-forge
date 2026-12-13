import { DatabaseSync } from 'node:sqlite';
import { toLocalDateString } from '../../shared/dateUtils';
import { StudyRepository } from '../db/repositories/studyRepo';
import { SpacedRepetitionService } from './spacedRepetition';

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}

export class CsvExportService {
  constructor(
    private readonly db: DatabaseSync,
    private readonly studyRepo: StudyRepository,
    private readonly srs: SpacedRepetitionService
  ) {}

  exportTopicsCsv(today: string = toLocalDateString()): string {
    const topics = this.studyRepo.listTopics(undefined, today);
    return toCsv(
      [
        'Topic ID',
        'Subject',
        'Title',
        'Priority',
        'Status',
        'Estimated Minutes',
        'Actual Minutes',
        'Planned Date',
        'Deadline Date',
        'Completed At',
        'Overdue',
      ],
      topics.map((t) => [
        t.id,
        t.subjectName ?? '',
        t.title,
        t.priority,
        t.status,
        t.estimatedMinutes,
        t.actualMinutes,
        t.plannedDate ?? '',
        t.deadlineDate ?? '',
        t.completedAt ?? '',
        t.isOverdue ? 'Yes' : 'No',
      ])
    );
  }

  exportRevisionsCsv(today: string = toLocalDateString()): string {
    const revisions = this.srs.listRevisions(today);
    return toCsv(
      [
        'Revision ID',
        'Subject',
        'Topic',
        'Revision #',
        'Scheduled Date',
        'Original Scheduled Date',
        'Status',
        'Bucket',
        'Days Overdue',
        'Rescheduled Count',
        'Completed At',
        'Source',
      ],
      revisions.map((r) => [
        r.id,
        r.subjectName,
        r.topicTitle,
        r.revisionNumber,
        r.scheduledDate,
        r.originalScheduledDate,
        r.status,
        r.bucket,
        r.daysOverdue,
        r.rescheduledCount,
        r.completedAt ?? '',
        r.source,
      ])
    );
  }

  exportStudySessionsCsv(): string {
    const rows = this.db
      .prepare(
        `SELECT ss.id, COALESCE(s.name, 'General') AS subject_name, COALESCE(t.title, 'Focus Session') AS topic_title,
                ss.session_type, ss.study_date, ss.duration_seconds, ss.completed_topic, ss.started_at, ss.ended_at
         FROM study_sessions ss
         LEFT JOIN subjects s ON s.id = ss.subject_id
         LEFT JOIN topics t ON t.id = ss.topic_id
         ORDER BY ss.started_at DESC`
      )
      .all() as Array<Record<string, unknown>>;

    return toCsv(
      ['Session ID', 'Subject', 'Topic', 'Type', 'Study Date', 'Duration (Minutes)', 'Completed Topic', 'Started At', 'Ended At'],
      rows.map((r) => [
        r.id,
        r.subject_name,
        r.topic_title,
        r.session_type,
        r.study_date,
        Math.round((Number(r.duration_seconds) / 60) * 10) / 10,
        r.completed_topic ? 'Yes' : 'No',
        r.started_at,
        r.ended_at,
      ])
    );
  }
}
