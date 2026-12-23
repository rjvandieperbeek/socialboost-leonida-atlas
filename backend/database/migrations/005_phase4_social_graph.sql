-- SocialBoost Player Hub — Phase 4 social graph
-- Apply manually to the isolated sb_playerhub_test database after backup.
-- This migration does not modify XP, progression, existing profile, share or moderation records.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS player_follows (
  follower_user_id BIGINT UNSIGNED NOT NULL,
  followed_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (follower_user_id, followed_user_id),
  KEY idx_player_follows_followed (followed_user_id, created_at),
  CONSTRAINT chk_player_follow_not_self CHECK (follower_user_id <> followed_user_id),
  CONSTRAINT fk_player_follows_follower FOREIGN KEY (follower_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_player_follows_followed FOREIGN KEY (followed_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS player_favorites (
  user_id BIGINT UNSIGNED NOT NULL,
  favorite_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, favorite_user_id),
  KEY idx_player_favorites_target (favorite_user_id, created_at),
  CONSTRAINT chk_player_favorite_not_self CHECK (user_id <> favorite_user_id),
  CONSTRAINT fk_player_favorites_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_player_favorites_target FOREIGN KEY (favorite_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS player_blocks (
  blocker_user_id BIGINT UNSIGNED NOT NULL,
  blocked_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (blocker_user_id, blocked_user_id),
  KEY idx_player_blocks_blocked (blocked_user_id, created_at),
  CONSTRAINT chk_player_block_not_self CHECK (blocker_user_id <> blocked_user_id),
  CONSTRAINT fk_player_blocks_blocker FOREIGN KEY (blocker_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_player_blocks_blocked FOREIGN KEY (blocked_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
