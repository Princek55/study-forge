import { describe, expect, it } from 'vitest';
import { openDatabase } from '../electron/db/connection';
import { runMigrations } from '../electron/db/migrator';
import { StudyRepository } from '../electron/db/repositories/studyRepo';
import { SpacedRepetitionService } from '../electron/services/spacedRepetition';

describe('Spaced Repetition Engine (+3d, +7d, +30d)', () => {
  it('schedules Dec 10 completion -> Dec 13, Dec 20, Jan 19 revisions', () => {
    const db = openDatabase(':memory:');
    runMigrations(db);
    const repo = new StudyRepository(db);
    const srs = new SpacedRepetitionService(db);

    const sub = repo.upsertSubject({
      name: 'Physics',
      color: '#3B82F6',
      icon: 'BookOpen',
      description: '',
      targetWeeklyMinutes: 300,
    });
    const topic = repo.upsertTopic({
      subjectId: sub.id,
      title: 'Electromagnetism',
      description: '',
      priority: 'high',
      status: 'pending',
      estimatedMinutes: 45,
    });

    const revisions = srs.completeTopicAndScheduleRevisions(topic.id, '2026-12-10');
    expect(revisions).toHaveLength(3);
    expect(revisions[0].scheduledDate).toBe('2026-12-13');
    expect(revisions[1].scheduledDate).toBe('2026-12-20');
    expect(revisions[2].scheduledDate).toBe('2027-01-19');
    db.close();
  });

  it('never skips overdue revisions and reschedules missed revisions accurately', () => {
    const db = openDatabase(':memory:');
    runMigrations(db);
    const repo = new StudyRepository(db);
    const srs = new SpacedRepetitionService(db);

    const sub = repo.upsertSubject({
      name: 'Chemistry',
      color: '#10B981',
      icon: 'BookOpen',
      description: '',
      targetWeeklyMinutes: 300,
    });
    const topic = repo.upsertTopic({
      subjectId: sub.id,
      title: 'Thermodynamics',
      description: '',
      priority: 'medium',
      status: 'pending',
      estimatedMinutes: 40,
    });

    srs.completeTopicAndScheduleRevisions(topic.id, '2026-12-01');
    // Rev 1 is 2026-12-04. Check on 2026-12-10 -> 6 days overdue, still present!
    const onDec10 = srs.listRevisions('2026-12-10');
    expect(onDec10[0].bucket).toBe('overdue');
    expect(onDec10[0].daysOverdue).toBe(6);
    expect(srs.getOverdueCount('2026-12-10')).toBe(1);

    // Reschedule missed Rev 1 to 2026-12-12 and shift Rev 2 (+7d -> 2026-12-19) & Rev 3 (+30d -> 2027-01-18)
    const rescheduled = srs.rescheduleRevision(onDec10[0].id, '2026-12-12', true, '2026-12-10');
    expect(rescheduled.scheduledDate).toBe('2026-12-12');
    expect(rescheduled.originalScheduledDate).toBe('2026-12-04');
    expect(rescheduled.rescheduledCount).toBe(1);

    const updatedList = srs.listRevisionsForTopic(topic.id, '2026-12-10');
    expect(updatedList[1].scheduledDate).toBe('2026-12-19');
    expect(updatedList[2].scheduledDate).toBe('2027-01-18');
    db.close();
  });
});
