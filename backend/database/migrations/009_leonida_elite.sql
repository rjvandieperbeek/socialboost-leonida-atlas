-- SocialBoost Player Hub — permanent earned Leonida Elite status
-- Additive schema. Apply only to isolated sb_playerhub_test after backup/rollback review.
-- Existing XP events, mission rows, levels and level rewards are not changed.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS player_elite_unlocks (
  user_id BIGINT UNSIGNED NOT NULL,
  criteria_version SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  unlocked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total_xp_at_unlock INT UNSIGNED NOT NULL,
  completed_missions_at_unlock SMALLINT UNSIGNED NOT NULL,
  activity_categories_at_unlock TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id),
  KEY idx_player_elite_unlocks_date (unlocked_at),
  CONSTRAINT fk_player_elite_unlocks_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
