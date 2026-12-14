PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS users(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','trainer','trainee')),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 email_verified INTEGER NOT NULL DEFAULT 1 CHECK(email_verified IN (0,1)),
 email_verified_at INTEGER,
 avatar_url TEXT NOT NULL DEFAULT '',
 headline TEXT NOT NULL DEFAULT '',
 bio TEXT NOT NULL DEFAULT '',
 phone TEXT NOT NULL DEFAULT '',
 location TEXT NOT NULL DEFAULT '',
 timezone TEXT NOT NULL DEFAULT '',
 department TEXT NOT NULL DEFAULT '',
 learning_goals TEXT NOT NULL DEFAULT '',
 skills_json TEXT NOT NULL DEFAULT '[]',
 linkedin_url TEXT NOT NULL DEFAULT '',
 portfolio_url TEXT NOT NULL DEFAULT '',
 profile_updated_at INTEGER,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions(
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 csrf TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS batches(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, trainer_id TEXT REFERENCES users(id), starts_on TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS enrollments(
 batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 PRIMARY KEY(batch_id,user_id)
);
CREATE TABLE IF NOT EXISTS courses(
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, category TEXT NOT NULL,
 description TEXT NOT NULL, image TEXT NOT NULL, color TEXT NOT NULL DEFAULT 'lime', published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS batch_courses(
 batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
 PRIMARY KEY(batch_id,course_id)
);
CREATE TABLE IF NOT EXISTS modules(
 id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE, title TEXT NOT NULL, position INTEGER NOT NULL,
 UNIQUE(course_id,position)
);
CREATE TABLE IF NOT EXISTS lessons(
 id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE, title TEXT NOT NULL, position INTEGER NOT NULL,
 video_url TEXT NOT NULL DEFAULT '', subtitle_url TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '', UNIQUE(module_id,position)
);
CREATE TABLE IF NOT EXISTS completions(
 user_id TEXT NOT NULL REFERENCES users(id), lesson_id TEXT NOT NULL REFERENCES lessons(id), completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,lesson_id)
);
CREATE TABLE IF NOT EXISTS notes(
 user_id TEXT NOT NULL REFERENCES users(id), lesson_id TEXT NOT NULL REFERENCES lessons(id), content TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,lesson_id)
);
CREATE TABLE IF NOT EXISTS assessments(
 id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id), owner_id TEXT NOT NULL REFERENCES users(id),
 title TEXT NOT NULL, pass_score INTEGER NOT NULL DEFAULT 60 CHECK(pass_score BETWEEN 0 AND 100), published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1))
);
CREATE TABLE IF NOT EXISTS questions(
 id TEXT PRIMARY KEY, assessment_id TEXT NOT NULL REFERENCES assessments(id), position INTEGER NOT NULL, prompt TEXT NOT NULL,
 options_json TEXT NOT NULL, correct_index INTEGER NOT NULL CHECK(correct_index BETWEEN 0 AND 3), explanation TEXT NOT NULL,
 UNIQUE(assessment_id,position)
);
CREATE TABLE IF NOT EXISTS attempts(
 id TEXT PRIMARY KEY, assessment_id TEXT NOT NULL REFERENCES assessments(id), user_id TEXT NOT NULL REFERENCES users(id),
 started_at INTEGER NOT NULL, submitted_at INTEGER, score REAL CHECK(score BETWEEN 0 AND 100), errors INTEGER CHECK(errors>=0),
 seconds INTEGER CHECK(seconds>=0), answers_json TEXT, correct INTEGER, total INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_attempt ON attempts(user_id,assessment_id) WHERE submitted_at IS NULL;
CREATE TABLE IF NOT EXISTS assignments(
 id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id), owner_id TEXT NOT NULL REFERENCES users(id),
 title TEXT NOT NULL, brief TEXT NOT NULL, due_on TEXT NOT NULL, max_score INTEGER NOT NULL DEFAULT 100 CHECK(max_score>0),
 published INTEGER NOT NULL DEFAULT 1 CHECK(published IN (0,1))
);
CREATE TABLE IF NOT EXISTS submissions(
 id TEXT PRIMARY KEY, assignment_id TEXT NOT NULL REFERENCES assignments(id), user_id TEXT NOT NULL REFERENCES users(id),
 response TEXT NOT NULL DEFAULT '', file_name TEXT, file_type TEXT, file_data BLOB, submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 score REAL, feedback TEXT, graded_by TEXT REFERENCES users(id), graded_at TEXT,
 UNIQUE(assignment_id,user_id)
);
CREATE TABLE IF NOT EXISTS audit_logs(
 id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT REFERENCES users(id), action TEXT NOT NULL,
 entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, details TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(1);

-- Extension 002 is additive: existing accounts and training history are retained.
CREATE TABLE IF NOT EXISTS training_sessions(
 id TEXT PRIMARY KEY, batch_id TEXT NOT NULL REFERENCES batches(id), course_id TEXT REFERENCES courses(id),
 title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', starts_at INTEGER NOT NULL,
 duration_minutes INTEGER NOT NULL CHECK(duration_minutes BETWEEN 1 AND 480), location_url TEXT NOT NULL DEFAULT '',
 created_by TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS training_sessions_batch ON training_sessions(batch_id,starts_at);
CREATE TABLE IF NOT EXISTS attendance(
 session_id TEXT NOT NULL REFERENCES training_sessions(id), user_id TEXT NOT NULL REFERENCES users(id),
 status TEXT NOT NULL CHECK(status IN ('present','late','absent','excused')), note TEXT NOT NULL DEFAULT '',
 marked_by TEXT NOT NULL REFERENCES users(id), marked_at INTEGER NOT NULL, PRIMARY KEY(session_id,user_id)
);
CREATE TABLE IF NOT EXISTS announcements(
 id TEXT PRIMARY KEY, batch_id TEXT NOT NULL REFERENCES batches(id), title TEXT NOT NULL, message TEXT NOT NULL,
 priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','important')),
 created_by TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS announcement_reads(
 announcement_id TEXT NOT NULL REFERENCES announcements(id), user_id TEXT NOT NULL REFERENCES users(id),
 read_at INTEGER NOT NULL, PRIMARY KEY(announcement_id,user_id)
);
CREATE TABLE IF NOT EXISTS learning_plans(
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), course_id TEXT NOT NULL REFERENCES courses(id),
 created_by TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, instructions TEXT NOT NULL,
 target_score INTEGER CHECK(target_score BETWEEN 1 AND 100), due_on TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'assigned' CHECK(status IN ('assigned','in_progress','submitted','resolved')),
 learner_note TEXT NOT NULL DEFAULT '', review_note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL,
 resolved_at INTEGER, resolved_by TEXT REFERENCES users(id), qualifying_attempt_id TEXT REFERENCES attempts(id)
);
CREATE INDEX IF NOT EXISTS learning_plans_user ON learning_plans(user_id,status);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(2);

-- Extension 003: personal learning tools, without changing existing records.
CREATE TABLE IF NOT EXISTS course_bookmarks(
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
 created_at INTEGER NOT NULL, PRIMARY KEY(user_id,course_id)
);
CREATE TABLE IF NOT EXISTS learner_preferences(
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 weekly_lesson_goal INTEGER NOT NULL DEFAULT 5 CHECK(weekly_lesson_goal BETWEEN 1 AND 50),
 updated_at INTEGER NOT NULL
);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(3);

-- Extension 004: private media, resumable playback and scoped conversations.
CREATE TABLE IF NOT EXISTS media_assets(
 id TEXT PRIMARY KEY, lesson_id TEXT NOT NULL UNIQUE REFERENCES lessons(id),
 source_path TEXT NOT NULL, subtitle_path TEXT, mime_type TEXT NOT NULL DEFAULT 'video/mp4',
 file_size INTEGER NOT NULL, imported_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS lesson_playback(
 user_id TEXT NOT NULL REFERENCES users(id), lesson_id TEXT NOT NULL REFERENCES lessons(id),
 position_seconds REAL NOT NULL DEFAULT 0, duration_seconds REAL NOT NULL DEFAULT 0,
 updated_at INTEGER NOT NULL, PRIMARY KEY(user_id,lesson_id)
);
CREATE TABLE IF NOT EXISTS conversations(
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('direct','batch')),
 batch_id TEXT UNIQUE REFERENCES batches(id), user_a TEXT REFERENCES users(id), user_b TEXT REFERENCES users(id),
 created_at INTEGER NOT NULL,
 CHECK((kind='batch' AND batch_id IS NOT NULL AND user_a IS NULL AND user_b IS NULL) OR (kind='direct' AND batch_id IS NULL AND user_a IS NOT NULL AND user_b IS NOT NULL AND user_a<user_b)),
 UNIQUE(user_a,user_b)
);
CREATE TABLE IF NOT EXISTS messages(
 id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id TEXT NOT NULL REFERENCES conversations(id),
 sender_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 4000),
 client_id TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(conversation_id,sender_id,client_id)
);
CREATE INDEX IF NOT EXISTS messages_conversation ON messages(conversation_id,id);
CREATE INDEX IF NOT EXISTS messages_sender_time ON messages(sender_id,created_at);
CREATE TABLE IF NOT EXISTS conversation_reads(
 conversation_id TEXT NOT NULL REFERENCES conversations(id), user_id TEXT NOT NULL REFERENCES users(id),
 last_message_id INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
 PRIMARY KEY(conversation_id,user_id)
);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(4);
CREATE TABLE IF NOT EXISTS watch_credit(user_id TEXT REFERENCES users, lesson_id TEXT REFERENCES lessons, frontier REAL NOT NULL, duration REAL NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(user_id,lesson_id));
CREATE TABLE IF NOT EXISTS focus_sessions(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users,seconds INTEGER DEFAULT 0,updated INTEGER NOT NULL,started INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS study_certificates(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users,course_id TEXT REFERENCES courses,issued INTEGER NOT NULL, UNIQUE(user_id,course_id));
CREATE TABLE IF NOT EXISTS course_feedback(user_id TEXT REFERENCES users,course_id TEXT REFERENCES courses,rating INTEGER,comment TEXT,updated INTEGER,PRIMARY KEY(user_id,course_id));
CREATE TABLE IF NOT EXISTS seat_requests(user_id TEXT REFERENCES users,batch_id TEXT REFERENCES batches,status TEXT,PRIMARY KEY(user_id,batch_id));
CREATE TABLE IF NOT EXISTS access_history(session_key TEXT PRIMARY KEY,user_id TEXT REFERENCES users,started INTEGER,last_seen INTEGER,expires INTEGER,ended INTEGER);
CREATE TABLE IF NOT EXISTS platform_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS assessment_deadlines(assessment_id TEXT PRIMARY KEY REFERENCES assessments(id),due_on TEXT NOT NULL);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(5);
CREATE TABLE IF NOT EXISTS lecture_references(
 lesson_id TEXT PRIMARY KEY REFERENCES lessons(id) ON DELETE CASCADE,
 provider TEXT NOT NULL, lecture_title TEXT NOT NULL, lecture_url TEXT NOT NULL, source_url TEXT NOT NULL
);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(6);

-- Extension 007: email verification, self-service password reset tokens and staff/cohort invitations.
CREATE TABLE IF NOT EXISTS auth_tokens(
 token_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL CHECK(purpose IN ('verify_email','password_reset')),
 email TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 used_at INTEGER,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_tokens_user ON auth_tokens(user_id,purpose);
CREATE TABLE IF NOT EXISTS invitations(
 id TEXT PRIMARY KEY,
 token_hash TEXT NOT NULL UNIQUE,
 email TEXT NOT NULL COLLATE NOCASE,
 name TEXT NOT NULL DEFAULT '',
 role TEXT NOT NULL CHECK(role IN ('admin','trainer','trainee')),
 batch_id TEXT REFERENCES batches(id) ON DELETE CASCADE,
 invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
 expires_at INTEGER NOT NULL,
 accepted_at INTEGER,
 accepted_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
 revoked_at INTEGER,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS invitations_email ON invitations(email,accepted_at,revoked_at);
CREATE TABLE IF NOT EXISTS email_deliveries(
 id TEXT PRIMARY KEY,
 recipient TEXT NOT NULL,
 template TEXT NOT NULL,
 subject TEXT NOT NULL,
 provider TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('sent','skipped','failed')),
 error TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL
);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(7);

-- Extension 008: threaded lesson Q&A and course discussions.
CREATE TABLE IF NOT EXISTS lesson_threads(
 id TEXT PRIMARY KEY,
 course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
 lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
 author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 4000),
 pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
 resolved INTEGER NOT NULL DEFAULT 0 CHECK(resolved IN (0,1)),
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS lesson_threads_lesson ON lesson_threads(lesson_id,pinned DESC,updated_at DESC);
CREATE INDEX IF NOT EXISTS lesson_threads_course ON lesson_threads(course_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS lesson_replies(
 id TEXT PRIMARY KEY,
 thread_id TEXT NOT NULL REFERENCES lesson_threads(id) ON DELETE CASCADE,
 author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 parent_reply_id TEXT REFERENCES lesson_replies(id) ON DELETE CASCADE,
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 4000),
 is_answer INTEGER NOT NULL DEFAULT 0 CHECK(is_answer IN (0,1)),
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS lesson_replies_thread ON lesson_replies(thread_id,created_at ASC);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(8);

-- Extension 009: persistent SQLite-backed rate limits across process restarts.
CREATE TABLE IF NOT EXISTS rate_limits(
 scope TEXT NOT NULL,
 key TEXT NOT NULL,
 count INTEGER NOT NULL DEFAULT 0,
 reset_at INTEGER NOT NULL,
 PRIMARY KEY(scope,key)
);
CREATE INDEX IF NOT EXISTS rate_limits_expiry ON rate_limits(reset_at);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(9);
