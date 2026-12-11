-- Optional manual reference migration for Supabase -> XAMPP MySQL sync.
-- The sync script (`xampp-api/sync_from_supabase.php`) also ensures these columns exist automatically.
ALTER TABLE users ADD COLUMN IF NOT EXISTS supabase_id VARCHAR(64) NULL UNIQUE;
ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS supabase_id BIGINT UNSIGNED NULL UNIQUE;
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS supabase_id BIGINT UNSIGNED NULL UNIQUE;
ALTER TABLE help_requests ADD COLUMN IF NOT EXISTS supabase_id BIGINT UNSIGNED NULL UNIQUE;
ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS supabase_id VARCHAR(64) NULL UNIQUE;
ALTER TABLE pending_scholar_imports ADD COLUMN IF NOT EXISTS supabase_id BIGINT UNSIGNED NULL UNIQUE;
