-- Read-only preflight for the Player Hub Progression v2 migration.
-- Run only after selecting the intended staging database in phpMyAdmin.
-- This script does not create, alter, update, or delete anything.

SELECT DATABASE() AS selected_database;

SELECT
  table_name,
  column_name,
  column_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name IN (
    'player_progression',
    'player_xp_events',
    'player_missions',
    'player_xp_claims'
  )
ORDER BY table_name, ordinal_position;

SELECT
  table_name,
  index_name,
  non_unique,
  seq_in_index,
  column_name
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name IN (
    'player_progression',
    'player_xp_events',
    'player_missions',
    'player_xp_claims'
  )
ORDER BY table_name, index_name, seq_in_index;

SELECT
  table_name,
  table_rows
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name IN (
    'player_progression',
    'player_xp_events',
    'player_missions',
    'player_xp_claims'
  )
ORDER BY table_name;
