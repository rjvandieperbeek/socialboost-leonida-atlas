-- SocialBoost Player Hub — community discussions
-- Additive schema for text posts, comments, reactions and reports.
-- Apply only to the isolated sb_playerhub_test database after backup/rollback review.
-- No existing player, XP, progress or curated-share rows are modified.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS player_community_posts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_user_id BIGINT UNSIGNED NOT NULL,
  category ENUM('discussion','question','tip','discovery','achievement','screenshot') NOT NULL DEFAULT 'discussion',
  title VARCHAR(100) NOT NULL,
  body TEXT NOT NULL,
  link_url VARCHAR(2048) NULL,
  status ENUM('published','hidden','removed') NOT NULL DEFAULT 'published',
  moderation_note VARCHAR(500) NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_community_posts_feed (status, id),
  KEY idx_community_posts_category_feed (status, category, id),
  KEY idx_community_posts_owner (owner_user_id, id),
  CONSTRAINT fk_community_posts_owner FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_posts_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS player_community_comments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_id BIGINT UNSIGNED NOT NULL,
  owner_user_id BIGINT UNSIGNED NOT NULL,
  parent_comment_id BIGINT UNSIGNED NULL,
  body VARCHAR(1200) NOT NULL,
  status ENUM('published','hidden','removed') NOT NULL DEFAULT 'published',
  moderation_note VARCHAR(500) NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_community_comments_post (post_id, status, id),
  KEY idx_community_comments_owner (owner_user_id, id),
  KEY idx_community_comments_parent (parent_comment_id, id),
  CONSTRAINT fk_community_comments_post FOREIGN KEY (post_id) REFERENCES player_community_posts (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_comments_owner FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_comments_parent FOREIGN KEY (parent_comment_id) REFERENCES player_community_comments (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_comments_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS player_community_reactions (
  post_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  reaction_type ENUM('like','love','helpful') NOT NULL DEFAULT 'like',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, user_id),
  KEY idx_community_reactions_user (user_id, created_at),
  CONSTRAINT fk_community_reactions_post FOREIGN KEY (post_id) REFERENCES player_community_posts (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_reactions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS player_community_rate_limits (
  user_id BIGINT UNSIGNED NOT NULL,
  action_key VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  window_started_at DATETIME NOT NULL,
  action_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, action_key),
  KEY idx_player_community_rate_limits_window (window_started_at),
  CONSTRAINT fk_player_community_rate_limits_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS player_community_post_reports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reporter_user_id BIGINT UNSIGNED NOT NULL,
  post_id BIGINT UNSIGNED NOT NULL,
  comment_id BIGINT UNSIGNED NULL,
  reason ENUM('spam','harassment','inappropriate','personal_information','impersonation','other') NOT NULL,
  details VARCHAR(500) NULL,
  status ENUM('pending','reviewed','dismissed') NOT NULL DEFAULT 'pending',
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  resolution_note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_community_post_reports_queue (status, created_at, id),
  KEY idx_community_post_reports_post (post_id, status),
  KEY idx_community_post_reports_comment (comment_id, status),
  CONSTRAINT fk_community_post_reports_reporter FOREIGN KEY (reporter_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_post_reports_post FOREIGN KEY (post_id) REFERENCES player_community_posts (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_post_reports_comment FOREIGN KEY (comment_id) REFERENCES player_community_comments (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_post_reports_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
