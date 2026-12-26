CREATE TABLE express_jobs (id TEXT PRIMARY KEY, report_id TEXT NOT NULL REFERENCES express_reports(id) ON DELETE CASCADE, kind TEXT NOT NULL, platform TEXT NOT NULL DEFAULT '', question_id TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, next_at TEXT NOT NULL, lease_token TEXT, lease_until TEXT, result TEXT, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX express_jobs_queue ON express_jobs(state,next_at);
--> statement-breakpoint
CREATE INDEX express_jobs_report ON express_jobs(report_id,kind);
--> statement-breakpoint
CREATE TABLE express_daily_usage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0);
