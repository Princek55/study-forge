-- Initial STUDYFORGE SQLite schema

CREATE TABLE IF NOT EXISTS migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#7C5CFC',
  icon TEXT NOT NULL DEFAULT 'BookOpen',
  description TEXT NOT NULL DEFAULT '',
  target_weekly_minutes INTEGER NOT NULL DEFAULT 300,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  estimated_minutes INTEGER NOT NULL DEFAULT 45,
  actual_minutes INTEGER NOT NULL DEFAULT 0,
  deadline_date TEXT,
  planned_date TEXT,
  completed_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_topics_subject ON topics(subject_id);
CREATE INDEX IF NOT EXISTS idx_topics_status ON topics(status);
CREATE INDEX IF NOT EXISTS idx_topics_planned_date ON topics(planned_date);
CREATE INDEX IF NOT EXISTS idx_topics_deadline_date ON topics(deadline_date);

CREATE TABLE IF NOT EXISTS study_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  scheduled_date TEXT NOT NULL,
  planned_minutes INTEGER NOT NULL DEFAULT 45,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'completed', 'missed', 'rescheduled')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE(topic_id, scheduled_date)
);

CREATE INDEX IF NOT EXISTS idx_study_plans_date ON study_plans(scheduled_date);

CREATE TABLE IF NOT EXISTS study_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  session_type TEXT NOT NULL DEFAULT 'topic_timer' CHECK (session_type IN ('topic_timer', 'pomodoro', 'focus_45hz', 'revision')),
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  completed_topic INTEGER NOT NULL DEFAULT 0,
  study_date TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_study_sessions_date ON study_sessions(study_date);
CREATE INDEX IF NOT EXISTS idx_study_sessions_topic ON study_sessions(topic_id);

CREATE TABLE IF NOT EXISTS active_timers (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
  topic_title TEXT NOT NULL DEFAULT 'Focus Session',
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  subject_name TEXT NOT NULL DEFAULT 'General',
  mode TEXT NOT NULL DEFAULT 'topic' CHECK (mode IN ('topic', 'pomodoro')),
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'paused', 'expired')),
  planned_seconds INTEGER NOT NULL DEFAULT 1500,
  elapsed_seconds INTEGER NOT NULL DEFAULT 0,
  remaining_seconds INTEGER NOT NULL DEFAULT 1500,
  extension_seconds_total INTEGER NOT NULL DEFAULT 0,
  extension_count INTEGER NOT NULL DEFAULT 0,
  pomodoro_phase TEXT NOT NULL DEFAULT 'focus' CHECK (pomodoro_phase IN ('focus', 'short_break', 'long_break')),
  pomodoro_cycle INTEGER NOT NULL DEFAULT 1,
  last_updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL,
  scheduled_date TEXT NOT NULL,
  original_scheduled_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  completed_at TEXT,
  rescheduled_count INTEGER NOT NULL DEFAULT 0,
  confidence_rating INTEGER,
  source TEXT NOT NULL DEFAULT 'spaced_repetition' CHECK (source IN ('spaced_repetition', 'quiz_recommendation', 'exam_prep'))
);

CREATE INDEX IF NOT EXISTS idx_revisions_status_date ON revisions(status, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_revisions_topic ON revisions(topic_id);

CREATE TABLE IF NOT EXISTS exams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  exam_name TEXT NOT NULL,
  exam_date TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_exams_date ON exams(exam_date);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notification_log (
  dedup_key TEXT PRIMARY KEY,
  sent_at TEXT NOT NULL
);
