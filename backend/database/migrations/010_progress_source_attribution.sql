-- Attribute each newly created XP claim to the progress source.
-- Existing claims are retained and explicitly marked as legacy imports.
-- player_xp_events already has a JSON metadata column; no XP rows are rewritten.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

ALTER TABLE player_xp_claims
  ADD COLUMN source_system VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'legacy_import' AFTER entity_type,
  ADD KEY idx_player_xp_claim_source_status (user_id, source_system, status, first_seen_at);
