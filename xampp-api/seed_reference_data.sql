INSERT INTO `schools` (`name`, `created_at`, `updated_at`) VALUES
  ('Cor Jesu College', NOW(), NOW()),
  ('SC Padada', NOW(), NOW()),
  ('Polytechnic', NOW(), NOW()),
  ('UM Digos', NOW(), NOW()),
  ('UM Bansalan', NOW(), NOW()),
  ('Serapion', NOW(), NOW()),
  ('SPAC', NOW(), NOW()),
  ("ST Mary's", NOW(), NOW())
ON DUPLICATE KEY UPDATE `name`=VALUES(`name`);