import { DatabaseSync } from 'node:sqlite';
import { ActiveTimerState, PomodoroPhase, TimerMode, TimerStatus } from '../../shared/types';
import { toLocalDateString } from '../../shared/dateUtils';
import { StudyRepository } from '../db/repositories/studyRepo';
import { SettingsRepository } from '../db/repositories/settingsRepo';
import { SpacedRepetitionService } from './spacedRepetition';

export class TimerService {
  private sessionStartedAt: string | null = null;
  private loggedElapsedSeconds = 0;

  constructor(
    private readonly db: DatabaseSync,
    private readonly studyRepo: StudyRepository,
    private readonly settingsRepo: SettingsRepository,
    private readonly srs: SpacedRepetitionService
  ) {
    this.ensureRow();
  }

  private ensureRow(): void {
    const row = this.db.prepare('SELECT id FROM active_timers WHERE id = 1').get();
    if (!row) {
      this.db
        .prepare(
          `INSERT INTO active_timers (
             id, topic_id, topic_title, subject_id, subject_name, mode, status,
             planned_seconds, elapsed_seconds, remaining_seconds, extension_seconds_total,
             extension_count, pomodoro_phase, pomodoro_cycle, last_updated_at
           ) VALUES (1, NULL, 'Focus Session', NULL, 'General', 'topic', 'idle', 1500, 0, 1500, 0, 0, 'focus', 1, ?)`
        )
        .run(new Date().toISOString());
    }
  }

  getState(): ActiveTimerState {
    this.ensureRow();
    const row = this.db.prepare('SELECT * FROM active_timers WHERE id = 1').get() as Record<string, unknown>;
    return {
      id: 1,
      topicId: row.topic_id !== null ? Number(row.topic_id) : null,
      topicTitle: String(row.topic_title),
      subjectId: row.subject_id !== null ? Number(row.subject_id) : null,
      subjectName: String(row.subject_name),
      mode: String(row.mode) as TimerMode,
      status: String(row.status) as TimerStatus,
      plannedSeconds: Number(row.planned_seconds),
      elapsedSeconds: Number(row.elapsed_seconds),
      remainingSeconds: Number(row.remaining_seconds),
      extensionSecondsTotal: Number(row.extension_seconds_total),
      extensionCount: Number(row.extension_count),
      pomodoroPhase: String(row.pomodoro_phase) as PomodoroPhase,
      pomodoroCycle: Number(row.pomodoro_cycle),
      lastUpdatedAt: String(row.last_updated_at),
    };
  }

  /**
   * Restores timer state after an app close/restart.
   * Running timers resume in 'paused' state at the exact saved remaining seconds so closed/AFK
   * hours never inflate actual study time, while expired timers stay 'expired'.
   */
  restoreOnStartup(): ActiveTimerState {
    const state = this.getState();
    this.loggedElapsedSeconds = state.elapsedSeconds;

    if (state.status === 'running') {
      if (state.remainingSeconds <= 0) {
        this.db
          .prepare("UPDATE active_timers SET status = 'expired', remaining_seconds = 0, last_updated_at = ? WHERE id = 1")
          .run(new Date().toISOString());
      } else {
        this.db
          .prepare("UPDATE active_timers SET status = 'paused', last_updated_at = ? WHERE id = 1")
          .run(new Date().toISOString());
      }
    }
    return this.getState();
  }

  startTimer(input: { topicId: number | null; mode: TimerMode; durationMinutes: number }): ActiveTimerState {
    const prev = this.getState();
    if (prev.status === 'running' || prev.status === 'paused') {
      this.flushPendingStudySession(false);
    }

    let topicTitle = input.mode === 'pomodoro' ? 'Pomodoro Focus' : 'Focus Session';
    let subjectId: number | null = null;
    let subjectName = 'General';

    if (input.topicId !== null) {
      const topic = this.studyRepo.getTopicById(input.topicId);
      if (!topic) throw new Error(`Topic ${input.topicId} not found`);
      topicTitle = topic.title;
      subjectId = topic.subjectId;
      subjectName = topic.subjectName ?? 'General';

      if (topic.status === 'pending') {
        this.db
          .prepare("UPDATE topics SET status = 'in_progress', updated_at = ? WHERE id = ?")
          .run(new Date().toISOString(), topic.id);
      }
    }

    const plannedSeconds = Math.max(60, input.durationMinutes * 60);
    const now = new Date().toISOString();
    this.sessionStartedAt = now;
    this.loggedElapsedSeconds = 0;

    this.db
      .prepare(
        `UPDATE active_timers
         SET topic_id = ?, topic_title = ?, subject_id = ?, subject_name = ?,
             mode = ?, status = 'running', planned_seconds = ?, elapsed_seconds = 0,
             remaining_seconds = ?, extension_seconds_total = 0, extension_count = 0,
             pomodoro_phase = 'focus', pomodoro_cycle = 1, last_updated_at = ?
         WHERE id = 1`
      )
      .run(
        input.topicId,
        topicTitle,
        subjectId,
        subjectName,
        input.mode,
        plannedSeconds,
        plannedSeconds,
        now
      );

    return this.getState();
  }

  pauseTimer(): ActiveTimerState {
    const state = this.getState();
    if (state.status !== 'running') return state;

    this.flushPendingStudySession(false);
    this.db
      .prepare("UPDATE active_timers SET status = 'paused', last_updated_at = ? WHERE id = 1")
      .run(new Date().toISOString());
    return this.getState();
  }

  resumeTimer(): ActiveTimerState {
    const state = this.getState();
    if (state.status !== 'paused') return state;
    if (state.remainingSeconds <= 0) {
      this.db
        .prepare("UPDATE active_timers SET status = 'expired', remaining_seconds = 0, last_updated_at = ? WHERE id = 1")
        .run(new Date().toISOString());
      return this.getState();
    }

    this.sessionStartedAt = new Date().toISOString();
    this.db
      .prepare("UPDATE active_timers SET status = 'running', last_updated_at = ? WHERE id = 1")
      .run(new Date().toISOString());
    return this.getState();
  }

  /**
   * Advances a running timer by `deltaSeconds`. Returns `{ state, justExpired }`.
   */
  tick(deltaSeconds: number = 1): { state: ActiveTimerState; justExpired: boolean } {
    const state = this.getState();
    if (state.status !== 'running') {
      return { state, justExpired: false };
    }

    const step = Math.max(1, Math.round(deltaSeconds));
    const actualAdvance = Math.min(step, state.remainingSeconds);
    const nextRemaining = Math.max(0, state.remainingSeconds - actualAdvance);
    const nextElapsed = state.elapsedSeconds + actualAdvance;
    const now = new Date().toISOString();

    if (nextRemaining === 0) {
      this.db
        .prepare(
          `UPDATE active_timers
           SET remaining_seconds = 0, elapsed_seconds = ?, status = 'expired', last_updated_at = ?
           WHERE id = 1`
        )
        .run(nextElapsed, now);

      this.flushPendingStudySession(false);
      return { state: this.getState(), justExpired: true };
    }

    this.db
      .prepare(
        `UPDATE active_timers
         SET remaining_seconds = ?, elapsed_seconds = ?, last_updated_at = ?
         WHERE id = 1`
      )
      .run(nextRemaining, nextElapsed, now);

    return { state: this.getState(), justExpired: false };
  }

  /**
   * Strict guard: Extension is ONLY permitted once the timer has expired (remainingSeconds === 0).
   */
  extendTimer(additionalMinutes: number): ActiveTimerState {
    const state = this.getState();
    if (state.status !== 'expired' || state.remainingSeconds > 0) {
      throw new Error('Time extension is only available after the timer reaches zero.');
    }

    const addSeconds = Math.max(60, Math.round(additionalMinutes * 60));
    const now = new Date().toISOString();
    this.sessionStartedAt = now;

    this.db
      .prepare(
        `UPDATE active_timers
         SET status = 'running',
             remaining_seconds = ?,
             extension_seconds_total = extension_seconds_total + ?,
             extension_count = extension_count + 1,
             last_updated_at = ?
         WHERE id = 1`
      )
      .run(addSeconds, addSeconds, now);

    return this.getState();
  }

  /**
   * Advances Pomodoro to the next phase (short/long break or next focus cycle).
   */
  advancePomodoroPhase(): ActiveTimerState {
    const state = this.getState();
    if (state.mode !== 'pomodoro') {
      throw new Error('Active timer is not in Pomodoro mode.');
    }
    const settings = this.settingsRepo.getAll();

    let nextPhase: PomodoroPhase = 'focus';
    let nextCycle = state.pomodoroCycle;
    let durationMinutes = settings.pomodoroFocusMinutes;

    if (state.pomodoroPhase === 'focus') {
      if (state.pomodoroCycle % 4 === 0) {
        nextPhase = 'long_break';
        durationMinutes = settings.pomodoroLongBreakMinutes;
      } else {
        nextPhase = 'short_break';
        durationMinutes = settings.pomodoroShortBreakMinutes;
      }
    } else {
      nextPhase = 'focus';
      nextCycle += 1;
      durationMinutes = settings.pomodoroFocusMinutes;
    }

    const seconds = durationMinutes * 60;
    const now = new Date().toISOString();
    this.sessionStartedAt = now;
    this.loggedElapsedSeconds = 0;

    this.db
      .prepare(
        `UPDATE active_timers
         SET status = 'running',
             pomodoro_phase = ?,
             pomodoro_cycle = ?,
             planned_seconds = ?,
             remaining_seconds = ?,
             elapsed_seconds = 0,
             last_updated_at = ?
         WHERE id = 1`
      )
      .run(nextPhase, nextCycle, seconds, seconds, now);

    return this.getState();
  }

  /**
   * Marks the active timer's topic as completed (triggering Spaced Repetition) and resets timer to idle.
   */
  completeTopicAndReset(completionDate: string = toLocalDateString()): {
    timer: ActiveTimerState;
    revisionsScheduled: number;
  } {
    const state = this.getState();
    this.flushPendingStudySession(true);

    let revisionsScheduled = 0;
    if (state.topicId !== null) {
      const revs = this.srs.completeTopicAndScheduleRevisions(state.topicId, completionDate);
      revisionsScheduled = revs.length;
    }

    const timer = this.resetToIdle();
    return { timer, revisionsScheduled };
  }

  stopAndReset(): ActiveTimerState {
    this.flushPendingStudySession(false);
    return this.resetToIdle();
  }

  private resetToIdle(): ActiveTimerState {
    const now = new Date().toISOString();
    this.sessionStartedAt = null;
    this.loggedElapsedSeconds = 0;
    this.db
      .prepare(
        `UPDATE active_timers
         SET status = 'idle',
             topic_id = NULL,
             topic_title = 'Focus Session',
             subject_id = NULL,
             subject_name = 'General',
             elapsed_seconds = 0,
             remaining_seconds = planned_seconds,
             extension_seconds_total = 0,
             extension_count = 0,
             pomodoro_phase = 'focus',
             last_updated_at = ?
         WHERE id = 1`
      )
      .run(now);
    return this.getState();
  }

  private flushPendingStudySession(completedTopic: boolean): void {
    const state = this.getState();
    const unlogged = state.elapsedSeconds - this.loggedElapsedSeconds;
    if (unlogged <= 0) return;

    // Do not count Pomodoro breaks as topic study minutes
    if (state.mode === 'pomodoro' && state.pomodoroPhase !== 'focus') {
      this.loggedElapsedSeconds = state.elapsedSeconds;
      return;
    }

    const now = new Date().toISOString();
    const startedAt =
      this.sessionStartedAt ?? new Date(Date.now() - unlogged * 1000).toISOString();

    this.studyRepo.recordStudySession({
      topicId: state.topicId,
      subjectId: state.subjectId,
      sessionType: state.mode === 'pomodoro' ? 'pomodoro' : 'topic_timer',
      startedAt,
      endedAt: now,
      durationSeconds: unlogged,
      completedTopic,
      studyDate: toLocalDateString(),
    });

    this.loggedElapsedSeconds = state.elapsedSeconds;
    this.sessionStartedAt = now;
  }
}
