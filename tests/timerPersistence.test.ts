import { describe, expect, it } from 'vitest';
import { openDatabase } from '../electron/db/connection';
import { runMigrations } from '../electron/db/migrator';
import { SettingsRepository } from '../electron/db/repositories/settingsRepo';
import { StudyRepository } from '../electron/db/repositories/studyRepo';
import { SpacedRepetitionService } from '../electron/services/spacedRepetition';
import { TimerService } from '../electron/services/timerService';

describe('Smart Study Timer Persistence & Extension Guard', () => {
  it('blocks extension before zero, unlocks extension after zero, and persists across restart', () => {
    const db = openDatabase(':memory:');
    runMigrations(db);
    const settingsRepo = new SettingsRepository(db);
    const studyRepo = new StudyRepository(db);
    const srs = new SpacedRepetitionService(db);
    const timer = new TimerService(db, studyRepo, settingsRepo, srs);

    const sub = studyRepo.upsertSubject({
      name: 'Networks',
      color: '#3B82F6',
      icon: 'BookOpen',
      description: '',
      targetWeeklyMinutes: 240,
    });
    const topic = studyRepo.upsertTopic({
      subjectId: sub.id,
      title: 'TCP Congestion Control',
      description: '',
      priority: 'high',
      status: 'pending',
      estimatedMinutes: 1,
    });

    const started = timer.startTimer({ topicId: topic.id, mode: 'topic', durationMinutes: 1 });
    expect(started.status).toBe('running');
    expect(started.remainingSeconds).toBe(60);

    // Must throw if extending before timer hits zero
    expect(() => timer.extendTimer(10)).toThrow(/only available after the timer reaches zero/i);

    // Simulate restart mid-timer: new TimerService restores as paused with exact remaining seconds
    timer.tick(15);
    const timerAfterRestart = new TimerService(db, studyRepo, settingsRepo, srs);
    const restored = timerAfterRestart.restoreOnStartup();
    expect(restored.status).toBe('paused');
    expect(restored.remainingSeconds).toBe(45);
    expect(restored.elapsedSeconds).toBe(15);

    // Resume and tick to zero
    timerAfterRestart.resumeTimer();
    const expiredResult = timerAfterRestart.tick(45);
    expect(expiredResult.justExpired).toBe(true);
    expect(expiredResult.state.status).toBe('expired');
    expect(expiredResult.state.remainingSeconds).toBe(0);

    // Extension is now permitted after zero
    const extended = timerAfterRestart.extendTimer(5);
    expect(extended.status).toBe('running');
    expect(extended.remainingSeconds).toBe(300);
    expect(extended.extensionCount).toBe(1);

    // Completing topic schedules 3 spaced revisions
    const completed = timerAfterRestart.completeTopicAndReset('2026-12-13');
    expect(completed.revisionsScheduled).toBe(3);
    expect(completed.timer.status).toBe('idle');
    expect(studyRepo.getTopicById(topic.id)?.status).toBe('completed');
    db.close();
  });
});
