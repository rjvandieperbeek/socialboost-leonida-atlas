-- Leonida+ research and opt-in features. Apply only to sb_playerhub_test after a verified backup.
-- No progression, mission, streak, reward or game-mode tables are modified.
SET NAMES utf8mb4;
SET time_zone = '+00:00';

ALTER TABLE users ADD COLUMN tier ENUM('free','plus') NOT NULL DEFAULT 'free';

CREATE TABLE leonida_plus_waitlist (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  email_normalized VARCHAR(254) NOT NULL,
  account_user_id BIGINT UNSIGNED NULL,
  identity_hash CHAR(64) NULL,
  consent_at DATETIME NOT NULL,
  consent_version VARCHAR(32) NOT NULL,
  verification_hash CHAR(64) NULL,
  vote_hash CHAR(64) NULL,
  unsubscribe_hash CHAR(64) NOT NULL,
  status ENUM('pending','confirmed','unsubscribed','erasure_requested') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  confirmed_at DATETIME NULL,
  unsubscribed_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_leonida_plus_email (email_normalized),
  UNIQUE KEY uq_leonida_plus_verify (verification_hash),
  UNIQUE KEY uq_leonida_plus_vote (vote_hash),
  UNIQUE KEY uq_leonida_plus_unsubscribe (unsubscribe_hash),
  KEY idx_leonida_plus_week (created_at,status),
  CONSTRAINT fk_leonida_plus_waitlist_user FOREIGN KEY (account_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE leonida_plus_votes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  identity_hash CHAR(64) NOT NULL,
  feature_key ENUM('bewaren','inzicht','stijl','streak_freezes','rust') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_leonida_plus_vote (identity_hash,feature_key),
  KEY idx_leonida_plus_vote_feature (feature_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE leonida_plus_poll (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  identity_hash CHAR(64) NOT NULL,
  price_band ENUM('0-1','1-2','2-4','4-6','more') NOT NULL,
  founders_interest TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_leonida_plus_poll_identity (identity_hash),
  KEY idx_leonida_plus_poll_price (price_band,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE leonida_plus_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_key ENUM('page_view','waitlist_started','waitlist_confirmed','vote_cast','poll_answered') NOT NULL,
  identity_hash CHAR(64) NULL,
  consent_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_leonida_plus_event_week (event_key,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE leonida_plus_rate_limits (
  identity_hash CHAR(64) NOT NULL,
  action_key VARCHAR(32) NOT NULL,
  window_started_at DATETIME NOT NULL,
  action_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (identity_hash,action_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE leonida_plus_analytics_consents (
  consent_hash CHAR(64) NOT NULL PRIMARY KEY,
  identity_hash CHAR(64) NOT NULL,
  consent_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  KEY idx_leonida_plus_analytics_active (revoked_at,consent_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
