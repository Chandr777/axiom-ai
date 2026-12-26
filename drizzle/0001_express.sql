CREATE TABLE express_reports (id TEXT PRIMARY KEY, lead_id TEXT NOT NULL UNIQUE REFERENCES leads(id) ON DELETE CASCADE, token TEXT NOT NULL UNIQUE, brief TEXT NOT NULL, questions TEXT NOT NULL, observations TEXT NOT NULL DEFAULT '[]', review TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'queued', version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, published_at TEXT);
--> statement-breakpoint
CREATE INDEX express_reports_status ON express_reports(status,created_at);
