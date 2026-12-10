-- SocialBoost Player Hub — Progression v2 claim storage candidate
-- Apply only after explicit review, backup/restore test and staging go/no-go.
-- This file is NOT run by CI against the live staging database.
-- Existing XP ledger rows are assigned Story Mode by the default value.
-- No historical XP event or idempotency key is rewritten.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

ALTER TABLE player_xp_events
  ADD COLUMN game_mode ENUM('story_mode','gta_online','both') NOT NULL DEFAULT 'story_mode' AFTER user_id,
  DROP INDEX uq_player_xp_entity,
  ADD UNIQUE KEY uq_player_xp_entity_mode (user_id, game_mode, event_type, entity_type, entity_id),
  ADD KEY idx_player_xp_mode_daily (user_id, game_mode, event_type, period_date);

-- Missions are scoped independently too. Existing missions retain today's
-- cross-mode behavior through the safe 'both' default.
ALTER TABLE player_missions
  ADD COLUMN game_mode ENUM('story_mode','gta_online','both') NOT NULL DEFAULT 'both' AFTER mission_id,
  DROP INDEX uq_player_mission_period,
  ADD UNIQUE KEY uq_player_mission_period_mode (user_id, mission_id, period_key, game_mode),
  ADD KEY idx_player_missions_user_period_mode (user_id, period_key, game_mode);

CREATE TABLE player_xp_claims (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  game_mode ENUM('story_mode','gta_online') NOT NULL,
  event_type VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  entity_type VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  canonical_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  character_scope ENUM('jason','lucia','shared','online') NOT NULL,
  xp_value SMALLINT UNSIGNED NOT NULL,
  status ENUM('pending','awarded') NOT NULL DEFAULT 'pending',
  first_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_evaluated_at DATETIME NULL,
  awarded_at DATETIME NULL,
  ledger_event_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_player_xp_claim_identity (user_id, game_mode, event_type, entity_type, canonical_id),
  UNIQUE KEY uq_player_xp_claim_ledger_event (ledger_event_id),
  KEY idx_player_xp_claim_pending (user_id, status, first_seen_at, id),
  CONSTRAINT chk_player_xp_claim_scope CHECK (
    (game_mode = 'story_mode' AND character_scope IN ('jason','lucia','shared'))
    OR (game_mode = 'gta_online' AND character_scope = 'online')
  ),
  CONSTRAINT fk_player_xp_claim_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_player_xp_claim_ledger FOREIGN KEY (ledger_event_id) REFERENCES player_xp_events (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
