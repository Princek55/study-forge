import { describe, expect, it } from 'vitest';
import { openDatabase } from '../electron/db/connection';
import { runMigrations } from '../electron/db/migrator';
import { SettingsRepository } from '../electron/db/repositories/settingsRepo';
import { StudyRepository } from '../electron/db/repositories/studyRepo';
import { SpacedRepetitionService } from '../electron/services/spacedRepetition';
import {
  inspectDatabaseData,
  migrateLegacyDatabaseIntoUserDb,
  SyncLocalAdapter,
} from '../electron/services/syncLocalAdapter';

describe('Multi-Device Cloud Sync & Legacy Migration', () => {
  it('captures offline changes in outbox and syncs cleanly across Windows and Android without duplicates', () => {
    const winDb = openDatabase(':memory:');
    const androidDb = openDatabase(':memory:');
    runMigrations(winDb);
    runMigrations(androidDb);

    const winRepo = new StudyRepository(winDb);
    const winSrs = new SpacedRepetitionService(winDb);
    const winSettings = new SettingsRepository(winDb);
    const winSync = new SyncLocalAdapter(winDb);

    const androidRepo = new StudyRepository(androidDb);
    const androidSrs = new SpacedRepetitionService(androidDb);
    const androidSync = new SyncLocalAdapter(androidDb);

    // Pre-seed Android with a different subject so integer IDs diverge (Android id=1 vs Windows id=1)
    androidRepo.upsertSubject({
      name: 'Chemistry',
      color: '#10B981',
      icon: 'FlaskConical',
      description: 'Organic chemistry',
      targetWeeklyMinutes: 240,
    });
    androidSync.ackOutbox(
      androidSync.getOutboxPayloads().map((p) => ({
        tableName: p.tableName,
        syncId: p.syncId,
        queuedAt: p.queuedAt,
      }))
    );

    // Windows creates Physics + Topic + Completes it (generating 3 revisions) + Settings offline
    const physics = winRepo.upsertSubject({
      name: 'Physics',
      color: '#7C5CFC',
      icon: 'Atom',
      description: 'Mechanics & Optics',
      targetWeeklyMinutes: 300,
    });
    const topic = winRepo.upsertTopic({
      subjectId: physics.id,
      title: 'Kinematics',
      description: 'Motion in 2D',
      priority: 'high',
      status: 'pending',
      estimatedMinutes: 60,
      plannedDate: '2026-12-17',
    });
    winSrs.completeTopicAndScheduleRevisions(topic.id, '2026-12-17');
    winSettings.update({ dailyGoalMinutes: 240 });

    const outbox = winSync.getOutboxPayloads();
    expect(outbox.length).toBeGreaterThanOrEqual(6); // subject, topic, study_plan, 3 revisions, settings

    // Simulate pushing Windows -> Cloud -> pulling onto Android
    const firstApply = androidSync.applyRemoteBatch(outbox);
    expect(firstApply.applied).toBe(outbox.length);

    // Verify Android has both Chemistry and Physics without ID collisions or duplicates
    const androidSubjects = androidRepo.listSubjectsWithStats();
    expect(androidSubjects.map((s) => s.name).sort()).toEqual(['Chemistry', 'Physics']);

    const androidTopics = androidRepo.listTopics();
    expect(androidTopics).toHaveLength(1);
    expect(androidTopics[0].title).toBe('Kinematics');
    expect(androidTopics[0].subjectName).toBe('Physics');

    const androidRevs = androidSrs.listRevisions('2026-12-17');
    expect(androidRevs).toHaveLength(3);

    // Applying the exact same batch again must be idempotent (zero duplicate rows)
    androidSync.applyRemoteBatch(outbox);
    expect(androidRepo.listTopics()).toHaveLength(1);
    expect(androidSrs.listRevisions('2026-12-17')).toHaveLength(3);

    // Remote pull must NOT pollute Android's local outbox (trigger suppression works)
    expect(androidSync.getOutboxPayloads()).toHaveLength(0);

    // Now delete topic on Windows and sync tombstone to Android
    winSync.ackOutbox(
      outbox.map((p) => ({
        tableName: p.tableName,
        syncId: p.syncId,
        queuedAt: p.queuedAt,
      }))
    );
    winRepo.deleteTopic(topic.id);
    const deleteOutbox = winSync.getOutboxPayloads();
    expect(deleteOutbox.some((p) => p.tableName === 'topics' && p.operation === 'delete')).toBe(true);

    androidSync.applyRemoteBatch(deleteOutbox);
    expect(androidRepo.listTopics()).toHaveLength(0);

    winDb.close();
    androidDb.close();
  });

  it('preserves newer pending local edits over stale remote updates', () => {
    const db = openDatabase(':memory:');
    runMigrations(db);
    const repo = new StudyRepository(db);
    const sync = new SyncLocalAdapter(db);

    const sub = repo.upsertSubject({
      name: 'Biology',
      color: '#22C55E',
      icon: 'Dna',
      description: 'Local offline edit',
      targetWeeklyMinutes: 180,
    });

    const outbox = sync.getOutboxPayloads();
    const subjectPayload = outbox.find((p) => p.tableName === 'subjects')!;
    const staleRemote = {
      ...subjectPayload,
      updatedAt: '2020-01-01T00:00:00.000Z',
      data: {
        ...subjectPayload.data!,
        description: 'Stale remote overwrite',
        updated_at: '2020-01-01T00:00:00.000Z',
      },
    };

    const res = sync.applyRemoteBatch([staleRemote]);
    expect(res.skipped).toBe(1);
    expect(repo.getSubjectById(sub.id)?.description).toBe('Local offline edit');
    db.close();
  });

  it('migrates legacy single-user SQLite database into isolated user workspace and queues cloud upload', () => {
    const legacyDb = openDatabase(':memory:');
    const userDb = openDatabase(':memory:');
    runMigrations(legacyDb);
    runMigrations(userDb);

    const legacyRepo = new StudyRepository(legacyDb);
    const legacySrs = new SpacedRepetitionService(legacyDb);
    const legacySettings = new SettingsRepository(legacyDb);

    const sub = legacyRepo.upsertSubject({
      name: 'Mathematics',
      color: '#3B82F6',
      icon: 'Calculator',
      description: 'Calculus & Linear Algebra',
      targetWeeklyMinutes: 400,
    });
    const topic = legacyRepo.upsertTopic({
      subjectId: sub.id,
      title: 'Eigenvalues',
      description: 'Characteristic polynomial',
      priority: 'critical',
      status: 'pending',
      estimatedMinutes: 90,
    });
    legacySrs.completeTopicAndScheduleRevisions(topic.id, '2026-12-17');
    legacyRepo.upsertExam({
      subjectId: sub.id,
      examName: 'Midterm Linear Algebra',
      examDate: '2026-12-28',
      notes: 'Focus on chapters 1-4',
    });
    legacySettings.update({ dailyGoalMinutes: 210 });

    const beforeInspect = inspectDatabaseData(legacyDb);
    expect(beforeInspect.hasLegacyData).toBe(true);
    expect(beforeInspect.subjectsCount).toBe(1);
    expect(beforeInspect.topicsCount).toBe(1);
    expect(beforeInspect.revisionsCount).toBe(3);
    expect(beforeInspect.examsCount).toBe(1);

    const migrated = migrateLegacyDatabaseIntoUserDb(legacyDb, userDb);
    expect(migrated.alreadyMigrated).toBe(true);

    // Legacy DB is marked migrated so second login won't prompt again
    expect(inspectDatabaseData(legacyDb).hasLegacyData).toBe(false);

    // User DB now owns all records and queued them in outbox for cloud upload
    const userRepo = new StudyRepository(userDb);
    const userSync = new SyncLocalAdapter(userDb);
    expect(userRepo.listSubjectsWithStats()).toHaveLength(1);
    expect(userRepo.listTopics()).toHaveLength(1);
    expect(userRepo.listExams()).toHaveLength(1);
    expect(userSync.getOutboxPayloads().length).toBeGreaterThanOrEqual(6);

    legacyDb.close();
    userDb.close();
  });
});
