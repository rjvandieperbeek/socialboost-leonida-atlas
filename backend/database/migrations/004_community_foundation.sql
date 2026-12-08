-- SocialBoost Player Hub — Phase 4 community foundation
-- Apply manually to the isolated sb_playerhub_test database only.
-- This migration prepares privacy, sharing moderation, reports and blocking.
-- Public user-generated content remains unavailable until moderation endpoints/UI
-- and their regression tests have been completed.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- Existing explicit visibility choices are preserved. Only the default changes:
-- new profiles and omitted visibility values must be private by default.
ALTER TABLE player_profiles
  MODIFY visibility ENUM('private', 'public') NOT NULL DEFAULT 'private',
  ADD COLUMN public_slug CHAR(22) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD COLUMN stats_visibility JSON NULL,
  ADD UNIQUE KEY uq_player_profiles_public_slug (public_slug);

CREATE TABLE player_blocks (
  blocker_user_id BIGINT UNSIGNED NOT NULL,
  blocked_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (blocker_user_id, blocked_user_id),
  KEY idx_player_blocks_blocked (blocked_user_id, created_at),
  CONSTRAINT fk_player_blocks_blocker FOREIGN KEY (blocker_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_player_blocks_blocked FOREIGN KEY (blocked_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_player_blocks_not_self CHECK (blocker_user_id <> blocked_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE player_public_shares (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_user_id BIGINT UNSIGNED NOT NULL,
  share_token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  resource_type ENUM('collection', 'discovery') NOT NULL,
  resource_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  title VARCHAR(100) NOT NULL,
  public_payload JSON NOT NULL,
  status ENUM('pending', 'approved', 'rejected', 'revoked') NOT NULL DEFAULT 'pending',
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  moderation_note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_player_public_shares_token (share_token_hash),
  KEY idx_player_public_shares_owner (owner_user_id, status, created_at),
  KEY idx_player_public_shares_moderation (status, created_at),
  CONSTRAINT fk_player_public_shares_owner FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_player_public_shares_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE player_reports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reporter_user_id BIGINT UNSIGNED NOT NULL,
  target_user_id BIGINT UNSIGNED NULL,
  share_id BIGINT UNSIGNED NULL,
  reason ENUM('spam', 'harassment', 'inappropriate', 'personal_information', 'impersonation', 'other') NOT NULL,
  details VARCHAR(500) NULL,
  status ENUM('pending', 'reviewing', 'resolved', 'dismissed') NOT NULL DEFAULT 'pending',
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  resolution_note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_player_reports_queue (status, created_at),
  KEY idx_player_reports_target (target_user_id, created_at),
  KEY idx_player_reports_share (share_id, created_at),
  CONSTRAINT fk_player_reports_reporter FOREIGN KEY (reporter_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_player_reports_target FOREIGN KEY (target_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_player_reports_share FOREIGN KEY (share_id) REFERENCES player_public_shares (id) ON DELETE SET NULL,
  CONSTRAINT fk_player_reports_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
  -- The API enforces that at least one target is supplied. This CHECK is omitted
  -- because the hosted MariaDB/MySQL compatibility layer rejects this FK-column
  -- expression even though the condition is valid SQL on other versions.
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE player_moderation_actions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  moderator_user_id BIGINT UNSIGNED NOT NULL,
  target_user_id BIGINT UNSIGNED NULL,
  share_id BIGINT UNSIGNED NULL,
  action ENUM('approve_share', 'reject_share', 'remove_share', 'restore_share', 'warn_user', 'suspend_user', 'review_report') NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_player_moderation_target (target_user_id, created_at),
  KEY idx_player_moderation_share (share_id, created_at),
  CONSTRAINT fk_player_moderation_actor FOREIGN KEY (moderator_user_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_player_moderation_target FOREIGN KEY (target_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_player_moderation_share FOREIGN KEY (share_id) REFERENCES player_public_shares (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lightweight per-account action throttling for reports and share submissions.
CREATE TABLE player_community_rate_limits (
  user_id BIGINT UNSIGNED NOT NULL,
  action_key VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  window_started_at DATETIME NOT NULL,
  action_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, action_key),
  CONSTRAINT fk_player_community_rate_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
