-- Apply once to the existing scholarship_hub database in phpMyAdmin.
-- Fresh installations already include these columns in mysql_schema.sql.
ALTER TABLE users
  ADD COLUMN import_category VARCHAR(20) NULL AFTER graduated_at,
  ADD COLUMN imported_at DATETIME NULL AFTER import_category,
  ADD INDEX users_import_category_imported_at_index (import_category, imported_at);
