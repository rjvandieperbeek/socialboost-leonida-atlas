-- Read-only preflight for the Player Hub Progression v2 migration.
-- Target: the existing isolated staging database (sb_playerhub_test).
-- IMPORTANT: this is inspection only. It never creates, alters, updates or deletes data.
-- Do NOT run migration 003 against a database where these tables already exist.
-- Migration 003 is only the original baseline schema for a fresh disposable database.

SELECT DATABASE() AS selected_database;

SHOW COLUMNS FROM player_progression;
SHOW INDEX FROM player_progression;

SHOW COLUMNS FROM player_xp_events;
SHOW INDEX FROM player_xp_events;

SHOW COLUMNS FROM player_missions;
SHOW INDEX FROM player_missions;

SHOW COLUMNS FROM player_progress;
SHOW INDEX FROM player_progress;

SHOW TABLE STATUS
WHERE Name IN (
  'player_progression',
  'player_xp_events',
  'player_missions',
  'player_xp_claims',
  'player_progress'
);
