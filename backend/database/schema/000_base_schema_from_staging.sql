
-- SocialBoost Player Hub schema (structure only), exported from staging
SET FOREIGN_KEY_CHECKS=0;

CREATE TABLE IF NOT EXISTS `email_tokens` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `purpose` enum('verify_email','password_reset') NOT NULL,
  `token_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `expires_at` datetime NOT NULL,
  `consumed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_email_tokens_hash` (`token_hash`),
  KEY `idx_email_tokens_user_purpose` (`user_id`,`purpose`,`expires_at`),
  KEY `idx_email_tokens_expiry` (`expires_at`),
  CONSTRAINT `fk_email_tokens_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leonida_plus_analytics_consents` (
  `consent_hash` char(64) NOT NULL,
  `identity_hash` char(64) NOT NULL,
  `consent_at` datetime NOT NULL,
  `revoked_at` datetime DEFAULT NULL,
  PRIMARY KEY (`consent_hash`),
  KEY `idx_leonida_plus_analytics_active` (`revoked_at`,`consent_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leonida_plus_events` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_key` enum('page_view','waitlist_started','waitlist_confirmed','vote_cast','poll_answered') NOT NULL,
  `identity_hash` char(64) DEFAULT NULL,
  `consent_at` datetime NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_leonida_plus_event_week` (`event_key`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leonida_plus_poll` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `identity_hash` char(64) NOT NULL,
  `price_band` enum('0-1','1-2','2-4','4-6','more') NOT NULL,
  `founders_interest` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_leonida_plus_poll_identity` (`identity_hash`),
  KEY `idx_leonida_plus_poll_price` (`price_band`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leonida_plus_rate_limits` (
  `identity_hash` char(64) NOT NULL,
  `action_key` varchar(32) NOT NULL,
  `window_started_at` datetime NOT NULL,
  `action_count` smallint(5) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`identity_hash`,`action_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leonida_plus_stripe_events` (
  `event_id` varchar(255) NOT NULL,
  `event_type` varchar(120) NOT NULL,
  `received_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leonida_plus_subscriptions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `account_user_id` bigint(20) unsigned NOT NULL,
  `stripe_customer_id` varchar(255) NOT NULL,
  `stripe_subscription_id` varchar(255) NOT NULL,
  `status` varchar(32) NOT NULL DEFAULT 'incomplete',
  `current_period_end` datetime DEFAULT NULL,
  `cancel_at_period_end` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_leonida_plus_subscription_user` (`account_user_id`),
  UNIQUE KEY `uq_leonida_plus_subscription_stripe` (`stripe_subscription_id`),
  KEY `idx_leonida_plus_subscription_status` (`status`),
  CONSTRAINT `fk_leonida_plus_subscription_user` FOREIGN KEY (`account_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leonida_plus_votes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `identity_hash` char(64) NOT NULL,
  `feature_key` enum('bewaren','inzicht','stijl','streak_freezes','rust') NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_leonida_plus_vote` (`identity_hash`,`feature_key`),
  KEY `idx_leonida_plus_vote_feature` (`feature_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leonida_plus_waitlist` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(254) NOT NULL,
  `email_normalized` varchar(254) NOT NULL,
  `account_user_id` bigint(20) unsigned DEFAULT NULL,
  `identity_hash` char(64) DEFAULT NULL,
  `consent_at` datetime NOT NULL,
  `consent_version` varchar(32) NOT NULL,
  `verification_hash` char(64) DEFAULT NULL,
  `vote_hash` char(64) DEFAULT NULL,
  `unsubscribe_hash` char(64) NOT NULL,
  `status` enum('pending','confirmed','unsubscribed','erasure_requested') NOT NULL DEFAULT 'pending',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `confirmed_at` datetime DEFAULT NULL,
  `unsubscribed_at` datetime DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_leonida_plus_email` (`email_normalized`),
  UNIQUE KEY `uq_leonida_plus_unsubscribe` (`unsubscribe_hash`),
  UNIQUE KEY `uq_leonida_plus_verify` (`verification_hash`),
  UNIQUE KEY `uq_leonida_plus_vote` (`vote_hash`),
  KEY `idx_leonida_plus_week` (`created_at`,`status`),
  KEY `fk_leonida_plus_waitlist_user` (`account_user_id`),
  CONSTRAINT `fk_leonida_plus_waitlist_user` FOREIGN KEY (`account_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `login_attempts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `identifier_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `network_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `succeeded` tinyint(1) NOT NULL DEFAULT 0,
  `attempted_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_login_identifier_time` (`identifier_hash`,`attempted_at`),
  KEY `idx_login_network_time` (`network_hash`,`attempted_at`),
  KEY `idx_login_attempted_at` (`attempted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_blocks` (
  `blocker_user_id` bigint(20) unsigned NOT NULL,
  `blocked_user_id` bigint(20) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`blocker_user_id`,`blocked_user_id`),
  KEY `idx_player_blocks_blocked` (`blocked_user_id`,`created_at`),
  CONSTRAINT `fk_player_blocks_blocked` FOREIGN KEY (`blocked_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_player_blocks_blocker` FOREIGN KEY (`blocker_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_player_blocks_not_self` CHECK (`blocker_user_id` <> `blocked_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_community_comments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` bigint(20) unsigned NOT NULL,
  `owner_user_id` bigint(20) unsigned NOT NULL,
  `parent_comment_id` bigint(20) unsigned DEFAULT NULL,
  `body` varchar(1200) NOT NULL,
  `status` enum('published','hidden','removed') NOT NULL DEFAULT 'published',
  `moderation_note` varchar(500) DEFAULT NULL,
  `reviewed_by` bigint(20) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_community_comments_post` (`post_id`,`status`,`id`),
  KEY `idx_community_comments_owner` (`owner_user_id`,`id`),
  KEY `idx_community_comments_parent` (`parent_comment_id`,`id`),
  KEY `fk_community_comments_reviewer` (`reviewed_by`),
  CONSTRAINT `fk_community_comments_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_community_comments_parent` FOREIGN KEY (`parent_comment_id`) REFERENCES `player_community_comments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_community_comments_post` FOREIGN KEY (`post_id`) REFERENCES `player_community_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_community_comments_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_community_post_reports` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `reporter_user_id` bigint(20) unsigned NOT NULL,
  `post_id` bigint(20) unsigned NOT NULL,
  `comment_id` bigint(20) unsigned DEFAULT NULL,
  `reason` enum('spam','harassment','inappropriate','personal_information','impersonation','other') NOT NULL,
  `details` varchar(500) DEFAULT NULL,
  `status` enum('pending','reviewed','dismissed') NOT NULL DEFAULT 'pending',
  `reviewed_by` bigint(20) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `resolution_note` varchar(500) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_community_post_reports_queue` (`status`,`created_at`,`id`),
  KEY `idx_community_post_reports_post` (`post_id`,`status`),
  KEY `idx_community_post_reports_comment` (`comment_id`,`status`),
  KEY `fk_community_post_reports_reporter` (`reporter_user_id`),
  KEY `fk_community_post_reports_reviewer` (`reviewed_by`),
  CONSTRAINT `fk_community_post_reports_comment` FOREIGN KEY (`comment_id`) REFERENCES `player_community_comments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_community_post_reports_post` FOREIGN KEY (`post_id`) REFERENCES `player_community_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_community_post_reports_reporter` FOREIGN KEY (`reporter_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_community_post_reports_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_community_posts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `owner_user_id` bigint(20) unsigned NOT NULL,
  `category` enum('discussion','question','tip','discovery','achievement','screenshot') NOT NULL DEFAULT 'discussion',
  `title` varchar(100) NOT NULL,
  `body` text NOT NULL,
  `link_url` varchar(2048) DEFAULT NULL,
  `status` enum('published','hidden','removed') NOT NULL DEFAULT 'published',
  `moderation_note` varchar(500) DEFAULT NULL,
  `reviewed_by` bigint(20) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_community_posts_feed` (`status`,`id`),
  KEY `idx_community_posts_category_feed` (`status`,`category`,`id`),
  KEY `idx_community_posts_owner` (`owner_user_id`,`id`),
  KEY `fk_community_posts_reviewer` (`reviewed_by`),
  CONSTRAINT `fk_community_posts_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_community_posts_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_community_rate_limits` (
  `user_id` bigint(20) unsigned NOT NULL,
  `action_key` varchar(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `window_started_at` datetime NOT NULL,
  `action_count` smallint(5) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`user_id`,`action_key`),
  CONSTRAINT `fk_player_community_rate_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_community_reactions` (
  `post_id` bigint(20) unsigned NOT NULL,
  `user_id` bigint(20) unsigned NOT NULL,
  `reaction_type` enum('like','love','helpful') NOT NULL DEFAULT 'like',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`post_id`,`user_id`),
  KEY `idx_community_reactions_user` (`user_id`,`created_at`),
  CONSTRAINT `fk_community_reactions_post` FOREIGN KEY (`post_id`) REFERENCES `player_community_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_community_reactions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_elite_unlocks` (
  `user_id` bigint(20) unsigned NOT NULL,
  `criteria_version` smallint(5) unsigned NOT NULL DEFAULT 1,
  `unlocked_at` datetime NOT NULL DEFAULT current_timestamp(),
  `total_xp_at_unlock` int(10) unsigned NOT NULL,
  `completed_missions_at_unlock` smallint(5) unsigned NOT NULL,
  `activity_categories_at_unlock` tinyint(3) unsigned NOT NULL,
  PRIMARY KEY (`user_id`),
  KEY `idx_player_elite_unlocks_date` (`unlocked_at`),
  CONSTRAINT `fk_player_elite_unlocks_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_favorites` (
  `user_id` bigint(20) unsigned NOT NULL,
  `favorite_user_id` bigint(20) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`user_id`,`favorite_user_id`),
  KEY `idx_player_favorites_target` (`favorite_user_id`,`created_at`),
  CONSTRAINT `fk_player_favorites_target` FOREIGN KEY (`favorite_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_player_favorites_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_player_favorite_not_self` CHECK (`user_id` <> `favorite_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_follows` (
  `follower_user_id` bigint(20) unsigned NOT NULL,
  `followed_user_id` bigint(20) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`follower_user_id`,`followed_user_id`),
  KEY `idx_player_follows_followed` (`followed_user_id`,`created_at`),
  CONSTRAINT `fk_player_follows_followed` FOREIGN KEY (`followed_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_player_follows_follower` FOREIGN KEY (`follower_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_player_follow_not_self` CHECK (`follower_user_id` <> `followed_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_missions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `mission_id` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `game_mode` enum('story_mode','gta_online','both') NOT NULL DEFAULT 'both',
  `period_key` varchar(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `progress` smallint(5) unsigned NOT NULL DEFAULT 0,
  `completed_at` datetime DEFAULT NULL,
  `reward_claimed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_player_mission_period_mode` (`user_id`,`mission_id`,`period_key`,`game_mode`),
  KEY `idx_player_missions_user_period` (`user_id`,`period_key`),
  KEY `idx_player_missions_user_period_mode` (`user_id`,`period_key`,`game_mode`),
  CONSTRAINT `fk_player_missions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_moderation_actions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `moderator_user_id` bigint(20) unsigned NOT NULL,
  `target_user_id` bigint(20) unsigned DEFAULT NULL,
  `share_id` bigint(20) unsigned DEFAULT NULL,
  `action` enum('approve_share','reject_share','remove_share','restore_share','warn_user','suspend_user','review_report') NOT NULL,
  `reason` varchar(500) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_player_moderation_target` (`target_user_id`,`created_at`),
  KEY `idx_player_moderation_share` (`share_id`,`created_at`),
  KEY `fk_player_moderation_actor` (`moderator_user_id`),
  CONSTRAINT `fk_player_moderation_actor` FOREIGN KEY (`moderator_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_player_moderation_share` FOREIGN KEY (`share_id`) REFERENCES `player_public_shares` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_player_moderation_target` FOREIGN KEY (`target_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_profiles` (
  `user_id` bigint(20) unsigned NOT NULL,
  `gamertag` varchar(24) NOT NULL DEFAULT '',
  `avatar_key` varchar(32) NOT NULL DEFAULT 'default',
  `bio` varchar(100) NOT NULL DEFAULT '',
  `visibility` enum('private','public') NOT NULL DEFAULT 'private',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `public_slug` char(22) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `stats_visibility` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`stats_visibility`)),
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_player_profiles_public_slug` (`public_slug`),
  CONSTRAINT `fk_player_profiles_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_progress` (
  `user_id` bigint(20) unsigned NOT NULL,
  `schema_version` smallint(5) unsigned NOT NULL DEFAULT 1,
  `revision` bigint(20) unsigned NOT NULL DEFAULT 0,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`payload`)),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_player_progress_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_progression` (
  `user_id` bigint(20) unsigned NOT NULL,
  `streak_days` smallint(5) unsigned NOT NULL DEFAULT 0,
  `last_login_date` date DEFAULT NULL,
  `last_mission_date` date DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_player_progression_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_public_shares` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `owner_user_id` bigint(20) unsigned NOT NULL,
  `share_token_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `resource_type` enum('collection','discovery') NOT NULL,
  `resource_id` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `title` varchar(100) NOT NULL,
  `public_payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`public_payload`)),
  `status` enum('pending','approved','rejected','revoked') NOT NULL DEFAULT 'pending',
  `reviewed_by` bigint(20) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `moderation_note` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_player_public_shares_token` (`share_token_hash`),
  KEY `idx_player_public_shares_owner` (`owner_user_id`,`status`,`created_at`),
  KEY `idx_player_public_shares_moderation` (`status`,`created_at`),
  KEY `fk_player_public_shares_reviewer` (`reviewed_by`),
  CONSTRAINT `fk_player_public_shares_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_player_public_shares_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_reports` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `reporter_user_id` bigint(20) unsigned NOT NULL,
  `target_user_id` bigint(20) unsigned DEFAULT NULL,
  `share_id` bigint(20) unsigned DEFAULT NULL,
  `reason` enum('spam','harassment','inappropriate','personal_information','impersonation','other') NOT NULL,
  `details` varchar(500) DEFAULT NULL,
  `status` enum('pending','reviewing','resolved','dismissed') NOT NULL DEFAULT 'pending',
  `reviewed_by` bigint(20) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `resolution_note` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_player_reports_queue` (`status`,`created_at`),
  KEY `idx_player_reports_target` (`target_user_id`,`created_at`),
  KEY `idx_player_reports_share` (`share_id`,`created_at`),
  KEY `fk_player_reports_reporter` (`reporter_user_id`),
  KEY `fk_player_reports_reviewer` (`reviewed_by`),
  CONSTRAINT `fk_player_reports_reporter` FOREIGN KEY (`reporter_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_player_reports_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_player_reports_share` FOREIGN KEY (`share_id`) REFERENCES `player_public_shares` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_player_reports_target` FOREIGN KEY (`target_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_xp_claims` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `game_mode` enum('story_mode','gta_online') NOT NULL,
  `event_type` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `entity_type` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `source_system` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'legacy_import',
  `canonical_id` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `character_scope` enum('jason','lucia','shared','online') NOT NULL,
  `xp_value` smallint(5) unsigned NOT NULL,
  `status` enum('pending','awarded') NOT NULL DEFAULT 'pending',
  `first_seen_at` datetime NOT NULL DEFAULT current_timestamp(),
  `last_evaluated_at` datetime DEFAULT NULL,
  `awarded_at` datetime DEFAULT NULL,
  `ledger_event_id` bigint(20) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_player_xp_claim_identity` (`user_id`,`game_mode`,`event_type`,`entity_type`,`canonical_id`),
  UNIQUE KEY `uq_player_xp_claim_ledger_event` (`ledger_event_id`),
  KEY `idx_player_xp_claim_pending` (`user_id`,`status`,`first_seen_at`,`id`),
  KEY `idx_player_xp_claim_source_status` (`user_id`,`source_system`,`status`,`first_seen_at`),
  CONSTRAINT `fk_player_xp_claim_ledger` FOREIGN KEY (`ledger_event_id`) REFERENCES `player_xp_events` (`id`),
  CONSTRAINT `fk_player_xp_claim_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_player_xp_claim_scope` CHECK (`game_mode` = 'story_mode' and `character_scope` in ('jason','lucia','shared') or `game_mode` = 'gta_online' and `character_scope` = 'online')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `player_xp_events` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `game_mode` enum('story_mode','gta_online','both') NOT NULL DEFAULT 'story_mode',
  `event_type` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `entity_type` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `entity_id` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `xp_awarded` smallint(5) unsigned NOT NULL,
  `period_date` date NOT NULL,
  `idempotency_key` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `metadata` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`metadata`)),
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_player_xp_idempotency` (`user_id`,`idempotency_key`),
  UNIQUE KEY `uq_player_xp_entity_mode` (`user_id`,`game_mode`,`event_type`,`entity_type`,`entity_id`),
  KEY `idx_player_xp_daily_cap` (`user_id`,`event_type`,`period_date`),
  KEY `idx_player_xp_recent` (`user_id`,`created_at`),
  KEY `idx_player_xp_mode_daily` (`user_id`,`game_mode`,`event_type`,`period_date`),
  CONSTRAINT `fk_player_xp_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `token_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `expires_at` datetime NOT NULL,
  `last_seen_at` datetime NOT NULL DEFAULT current_timestamp(),
  `revoked_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sessions_token_hash` (`token_hash`),
  KEY `idx_sessions_user_expiry` (`user_id`,`expires_at`),
  KEY `idx_sessions_expiry` (`expires_at`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_identities` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `provider` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `provider_subject` varchar(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `provider_email` varchar(254) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_identity_provider_subject` (`provider`,`provider_subject`),
  UNIQUE KEY `uq_identity_user_provider` (`user_id`,`provider`),
  KEY `idx_identity_email` (`provider_email`),
  CONSTRAINT `fk_user_identities_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(254) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `email_verified_at` datetime DEFAULT NULL,
  `status` enum('pending_verification','active','disabled') NOT NULL DEFAULT 'pending_verification',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_status_created` (`status`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS=1;
