CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, role TEXT NOT NULL, password_hash TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT NOT NULL, sector TEXT NOT NULL, group_name TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE memberships (user_id TEXT NOT NULL REFERENCES users(id), company_id TEXT NOT NULL REFERENCES companies(id), PRIMARY KEY(user_id,company_id));
--> statement-breakpoint
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE items (id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), kind TEXT NOT NULL, title TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0, date TEXT NOT NULL, status TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', ref_id TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}', unique_key TEXT NOT NULL, UNIQUE(company_id,kind,unique_key));
--> statement-breakpoint
CREATE INDEX items_lookup ON items(company_id,kind,date,status);
--> statement-breakpoint
CREATE TABLE audit (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, user_id TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, details TEXT NOT NULL, created TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX audit_lookup ON audit(company_id,created);
--> statement-breakpoint
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE files (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, object_key TEXT NOT NULL, digest TEXT NOT NULL, UNIQUE(company_id,digest));
--> statement-breakpoint
CREATE TABLE login_limits (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, reset INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE permissions (user_id TEXT NOT NULL, company_id TEXT NOT NULL, module TEXT NOT NULL, access TEXT NOT NULL, PRIMARY KEY(user_id,company_id,module));
