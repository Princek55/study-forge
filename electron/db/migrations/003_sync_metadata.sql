-- Multi-device cloud sync metadata, UUID sync_id columns, and offline outbox triggers

CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_outbox (
  table_name TEXT NOT NULL,
  sync_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('upsert', 'delete')),
  queued_at TEXT NOT NULL,
  PRIMARY KEY (table_name, sync_id)
);

-- Add sync_id (and updated_at where missing) to all synced tables
ALTER TABLE subjects ADD COLUMN sync_id TEXT;
ALTER TABLE topics ADD COLUMN sync_id TEXT;

ALTER TABLE study_plans ADD COLUMN sync_id TEXT;
ALTER TABLE study_plans ADD COLUMN updated_at TEXT;

ALTER TABLE study_sessions ADD COLUMN sync_id TEXT;
ALTER TABLE study_sessions ADD COLUMN updated_at TEXT;

ALTER TABLE revisions ADD COLUMN sync_id TEXT;
ALTER TABLE revisions ADD COLUMN updated_at TEXT;

ALTER TABLE exams ADD COLUMN sync_id TEXT;
ALTER TABLE exams ADD COLUMN updated_at TEXT;

ALTER TABLE topic_notes ADD COLUMN sync_id TEXT;
ALTER TABLE topic_notes ADD COLUMN updated_at TEXT;

ALTER TABLE ai_conversations ADD COLUMN sync_id TEXT;

ALTER TABLE ai_messages ADD COLUMN sync_id TEXT;
ALTER TABLE ai_messages ADD COLUMN updated_at TEXT;

ALTER TABLE quiz_sessions ADD COLUMN sync_id TEXT;
ALTER TABLE quiz_sessions ADD COLUMN updated_at TEXT;

ALTER TABLE quiz_questions ADD COLUMN sync_id TEXT;
ALTER TABLE quiz_questions ADD COLUMN updated_at TEXT;

ALTER TABLE weekly_reports ADD COLUMN sync_id TEXT;
ALTER TABLE weekly_reports ADD COLUMN updated_at TEXT;

-- Unique indexes on sync_id for O(1) cross-device mapping
CREATE UNIQUE INDEX IF NOT EXISTS idx_subjects_sync_id ON subjects(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_topics_sync_id ON topics(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_study_plans_sync_id ON study_plans(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_study_sessions_sync_id ON study_sessions(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_revisions_sync_id ON revisions(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_exams_sync_id ON exams(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_topic_notes_sync_id ON topic_notes(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_conversations_sync_id ON ai_conversations(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_messages_sync_id ON ai_messages(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_sessions_sync_id ON quiz_sessions(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_questions_sync_id ON quiz_questions(sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_weekly_reports_sync_id ON weekly_reports(sync_id);

-- Backfill sync_id and updated_at for any pre-existing rows
UPDATE subjects SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))) WHERE sync_id IS NULL;
UPDATE topics SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))) WHERE sync_id IS NULL;
UPDATE study_plans SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, created_at) WHERE sync_id IS NULL;
UPDATE study_sessions SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, ended_at) WHERE sync_id IS NULL;
UPDATE revisions SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, completed_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE sync_id IS NULL;
UPDATE exams SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, created_at) WHERE sync_id IS NULL;
UPDATE topic_notes SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, created_at) WHERE sync_id IS NULL;
UPDATE ai_conversations SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))) WHERE sync_id IS NULL;
UPDATE ai_messages SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, created_at) WHERE sync_id IS NULL;
UPDATE quiz_sessions SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, completed_at, created_at) WHERE sync_id IS NULL;
UPDATE quiz_questions SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, answered_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE sync_id IS NULL;
UPDATE weekly_reports SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, created_at) WHERE sync_id IS NULL;

-- Triggers: subjects
CREATE TRIGGER IF NOT EXISTS trg_subjects_ai AFTER INSERT ON subjects
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE subjects SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('subjects', (SELECT sync_id FROM subjects WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_subjects_au AFTER UPDATE ON subjects
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('subjects', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_subjects_ad AFTER DELETE ON subjects
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('subjects', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: topics
CREATE TRIGGER IF NOT EXISTS trg_topics_ai AFTER INSERT ON topics
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE topics SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('topics', (SELECT sync_id FROM topics WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_topics_au AFTER UPDATE ON topics
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('topics', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_topics_ad AFTER DELETE ON topics
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('topics', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: study_plans
CREATE TRIGGER IF NOT EXISTS trg_study_plans_ai AFTER INSERT ON study_plans
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE study_plans SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('study_plans', (SELECT sync_id FROM study_plans WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_study_plans_au AFTER UPDATE ON study_plans
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('study_plans', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_study_plans_ad AFTER DELETE ON study_plans
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('study_plans', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: study_sessions
CREATE TRIGGER IF NOT EXISTS trg_study_sessions_ai AFTER INSERT ON study_sessions
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE study_sessions SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('study_sessions', (SELECT sync_id FROM study_sessions WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_study_sessions_au AFTER UPDATE ON study_sessions
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('study_sessions', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_study_sessions_ad AFTER DELETE ON study_sessions
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('study_sessions', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: revisions
CREATE TRIGGER IF NOT EXISTS trg_revisions_ai AFTER INSERT ON revisions
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE revisions SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('revisions', (SELECT sync_id FROM revisions WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_revisions_au AFTER UPDATE ON revisions
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('revisions', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_revisions_ad AFTER DELETE ON revisions
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('revisions', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: exams
CREATE TRIGGER IF NOT EXISTS trg_exams_ai AFTER INSERT ON exams
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE exams SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('exams', (SELECT sync_id FROM exams WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_exams_au AFTER UPDATE ON exams
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('exams', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_exams_ad AFTER DELETE ON exams
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('exams', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: topic_notes
CREATE TRIGGER IF NOT EXISTS trg_topic_notes_ai AFTER INSERT ON topic_notes
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE topic_notes SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('topic_notes', (SELECT sync_id FROM topic_notes WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_topic_notes_au AFTER UPDATE ON topic_notes
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('topic_notes', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_topic_notes_ad AFTER DELETE ON topic_notes
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('topic_notes', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: ai_conversations
CREATE TRIGGER IF NOT EXISTS trg_ai_conversations_ai AFTER INSERT ON ai_conversations
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE ai_conversations SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('ai_conversations', (SELECT sync_id FROM ai_conversations WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_conversations_au AFTER UPDATE ON ai_conversations
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('ai_conversations', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_conversations_ad AFTER DELETE ON ai_conversations
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('ai_conversations', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: ai_messages
CREATE TRIGGER IF NOT EXISTS trg_ai_messages_ai AFTER INSERT ON ai_messages
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE ai_messages SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('ai_messages', (SELECT sync_id FROM ai_messages WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_messages_au AFTER UPDATE ON ai_messages
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('ai_messages', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_messages_ad AFTER DELETE ON ai_messages
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('ai_messages', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: quiz_sessions
CREATE TRIGGER IF NOT EXISTS trg_quiz_sessions_ai AFTER INSERT ON quiz_sessions
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE quiz_sessions SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('quiz_sessions', (SELECT sync_id FROM quiz_sessions WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_quiz_sessions_au AFTER UPDATE ON quiz_sessions
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('quiz_sessions', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_quiz_sessions_ad AFTER DELETE ON quiz_sessions
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('quiz_sessions', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: quiz_questions
CREATE TRIGGER IF NOT EXISTS trg_quiz_questions_ai AFTER INSERT ON quiz_questions
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE quiz_questions SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('quiz_questions', (SELECT sync_id FROM quiz_questions WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_quiz_questions_au AFTER UPDATE ON quiz_questions
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('quiz_questions', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_quiz_questions_ad AFTER DELETE ON quiz_questions
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('quiz_questions', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: weekly_reports
CREATE TRIGGER IF NOT EXISTS trg_weekly_reports_ai AFTER INSERT ON weekly_reports
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  UPDATE weekly_reports SET sync_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', (abs(random()) % 4) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))), updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = NEW.id AND sync_id IS NULL;
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('weekly_reports', (SELECT sync_id FROM weekly_reports WHERE id = NEW.id), 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_weekly_reports_au AFTER UPDATE ON weekly_reports
WHEN NEW.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('weekly_reports', NEW.sync_id, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_weekly_reports_ad AFTER DELETE ON weekly_reports
WHEN OLD.sync_id IS NOT NULL AND COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('weekly_reports', OLD.sync_id, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

-- Triggers: app_settings (sync_id = setting key)
CREATE TRIGGER IF NOT EXISTS trg_app_settings_ai AFTER INSERT ON app_settings
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('app_settings', NEW.key, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_app_settings_au AFTER UPDATE ON app_settings
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('app_settings', NEW.key, 'upsert', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER IF NOT EXISTS trg_app_settings_ad AFTER DELETE ON app_settings
WHEN COALESCE((SELECT value FROM sync_state WHERE key = 'suppress_triggers'), '0') != '1'
BEGIN
  INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
  VALUES ('app_settings', OLD.key, 'delete', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;
