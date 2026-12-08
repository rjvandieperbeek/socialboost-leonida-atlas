-- SocialBoost Player Hub — Phase 3 progression ledger
-- Apply manually to the isolated sb_playerhub_test database only.
-- XP is an immutable server-side event ledger; client totals are never accepted.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE player_progression (
  user_id BIGINT UNSIGNED NOT NULL,
  streak_days SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  last_login_date DATE NULL,
  last_mission_date DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_player_progression_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE player_xp_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  event_type VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  entity_type VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  entity_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  xp_awarded SMALLINT UNSIGNED NOT NULL,
  period_date DATE NOT NULL,
  idempotency_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  metadata JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_player_xp_idempotency (user_id, idempotency_key),
  UNIQUE KEY uq_player_xp_entity (user_id, event_type, entity_type, entity_id),
  KEY idx_player_xp_daily_cap (user_id, event_type, period_date),
  KEY idx_player_xp_recent (user_id, created_at),
  CONSTRAINT fk_player_xp_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE player_missions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  mission_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  period_key VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  progress SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  completed_at DATETIME NULL,
  reward_claimed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_player_mission_period (user_id, mission_id, period_key),
  KEY idx_player_missions_user_period (user_id, period_key),
  CONSTRAINT fk_player_missions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
