import { describe, expect, it } from 'vitest';
import { openDatabase } from '../electron/db/connection';
import { runMigrations } from '../electron/db/migrator';
import { SettingsRepository } from '../electron/db/repositories/settingsRepo';
import { StudyRepository } from '../electron/db/repositories/studyRepo';
import { buildSanitizedStudyContext } from '../electron/services/aiService';
import { AnalyticsService } from '../electron/services/analyticsService';
import { CsvExportService, escapeCsvCell } from '../electron/services/csvExportService';
import { maskApiKey } from '../electron/services/secureStorage';
import { SpacedRepetitionService } from '../electron/services/spacedRepetition';

describe('CSV Export & Privacy Sanitization', () => {
  it('properly escapes CSV cells and exports topics/revisions', () => {
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');

    const db = openDatabase(':memory:');
    runMigrations(db);
    const repo = new StudyRepository(db);
    const settingsRepo = new SettingsRepository(db);
    const srs = new SpacedRepetitionService(db);
    const analytics = new AnalyticsService(db, repo, settingsRepo, srs);
    const csv = new CsvExportService(db, repo, srs);

    const sub = repo.upsertSubject({
      name: 'Systems, C++',
      color: '#3B82F6',
      icon: 'BookOpen',
      description: '',
      targetWeeklyMinutes: 240,
    });
    repo.upsertTopic({
      subjectId: sub.id,
      title: 'Memory "Allocators"',
      description: '',
      priority: 'high',
      status: 'pending',
      estimatedMinutes: 50,
    });

    const topicsCsv = csv.exportTopicsCsv('2026-12-13');
    expect(topicsCsv).toContain('"Systems, C++"');
    expect(topicsCsv).toContain('"Memory ""Allocators"""');

    const contextJson = buildSanitizedStudyContext({
      today: '2026-12-13',
      subjects: repo.listSubjectsWithStats('2026-12-13'),
      topics: repo.listTopics(undefined, '2026-12-13'),
      revisions: srs.listRevisions('2026-12-13'),
      exams: repo.listExams('2026-12-13'),
      weeklyMetrics: analytics.computeWeeklyMetrics('2026-12-13'),
    });
    expect(contextJson).toContain('Memory \\"Allocators\\"');
    expect(maskApiKey('sk-test-1234567890abcdef')).toBe('sk-t••••cdef');
    db.close();
  });
});
