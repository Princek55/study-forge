import { describe, expect, it } from 'vitest';
import { openDatabase } from '../electron/db/connection';
import { runMigrations } from '../electron/db/migrator';
import { StudyRepository } from '../electron/db/repositories/studyRepo';
import { RecoveryAndExamPlanner } from '../electron/services/recoveryPlanner';

describe('Missed-Topic Recovery & Exam Planner', () => {
  it('detects missed topics, prioritizes exam subjects, and builds pre-exam slots', () => {
    const db = openDatabase(':memory:');
    runMigrations(db);
    const repo = new StudyRepository(db);
    const planner = new RecoveryAndExamPlanner(repo);

    const sub = repo.upsertSubject({
      name: 'Linear Algebra',
      color: '#7C5CFC',
      icon: 'BookOpen',
      description: '',
      targetWeeklyMinutes: 300,
    });

    const overdueTopic = repo.upsertTopic({
      subjectId: sub.id,
      title: 'Eigenvalues & Eigenvectors',
      description: '',
      priority: 'critical',
      status: 'pending',
      estimatedMinutes: 60,
      deadlineDate: '2026-12-10',
      plannedDate: '2026-12-10',
    });

    const normalTopic = repo.upsertTopic({
      subjectId: sub.id,
      title: 'SVD Decomposition',
      description: '',
      priority: 'medium',
      status: 'pending',
      estimatedMinutes: 45,
    });

    const recovery = planner.generateRecoveryPlan(120, '2026-12-13');
    expect(recovery).toHaveLength(1);
    expect(recovery[0].topicId).toBe(overdueTopic.id);
    expect(recovery[0].suggestedDate).toBe('2026-12-13');

    const exam = repo.upsertExam(
      {
        subjectId: sub.id,
        examName: 'Final Exam',
        examDate: '2026-12-20',
        notes: '',
      },
      '2026-12-13'
    );
    expect(exam.daysRemaining).toBe(7);
    expect(exam.needsAttention).toBe(true);

    const prioritized = planner.getExamPrioritizedTopics('2026-12-13');
    expect(prioritized.map((p) => p.topic.id)).toEqual([overdueTopic.id, normalTopic.id]);

    const slots = planner.generatePreExamRevisionPlan(exam.id, '2026-12-13');
    expect(slots).toHaveLength(2);
    expect(slots[0].actionType).toBe('study');
    db.close();
  });
});
