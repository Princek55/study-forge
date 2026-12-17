import { describe, expect, it } from 'vitest';
import { openDatabase } from '../electron/db/connection';
import { runMigrations } from '../electron/db/migrator';
import { StudyRepository } from '../electron/db/repositories/studyRepo';

describe('SQLite Migrations & Repository CRUD', () => {
  it('applies migrations idempotently and performs CRUD + global search', () => {
    const db = openDatabase(':memory:');
    const first = runMigrations(db);
    expect(first).toEqual([
      '001_initial_schema.sql',
      '002_ai_and_reports.sql',
      '003_sync_metadata.sql',
    ]);
    const second = runMigrations(db);
    expect(second).toEqual([]);

    const repo = new StudyRepository(db);
    const subject = repo.upsertSubject({
      name: 'Algorithms',
      color: '#7C5CFC',
      icon: 'BookOpen',
      description: 'Graphs and DP',
      targetWeeklyMinutes: 360,
    });

    const topic = repo.upsertTopic({
      subjectId: subject.id,
      title: 'Dijkstra Shortest Path',
      description: 'Priority queue implementation',
      priority: 'high',
      status: 'pending',
      estimatedMinutes: 60,
      deadlineDate: '2026-12-20',
      plannedDate: '2026-12-13',
    });

    expect(topic.subjectName).toBe('Algorithms');
    expect(repo.listTopics({ subjectId: subject.id })).toHaveLength(1);

    const searchHits = repo.globalSearch('Dijkstra');
    expect(searchHits.some((h) => h.type === 'topic' && h.id === topic.id)).toBe(true);

    repo.deleteTopic(topic.id);
    expect(repo.listTopics({ subjectId: subject.id })).toHaveLength(0);
    db.close();
  });
});
