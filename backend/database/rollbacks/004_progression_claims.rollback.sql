-- SocialBoost Player Hub — Progression v2 candidate rollback
-- Only valid before the claim API is enabled and before any claims or GTA Online
-- XP events have been written. The guard deliberately aborts if data would be lost.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

DELIMITER //
CREATE PROCEDURE assert_progression_v2_rollback_safe()
BEGIN
  IF EXISTS (SELECT 1 FROM player_xp_claims LIMIT 1) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Rollback refused: player_xp_claims contains data.';
  END IF;

  IF EXISTS (SELECT 1 FROM player_xp_events WHERE game_mode = 'gta_online' LIMIT 1) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Rollback refused: GTA Online XP events exist.';
  END IF;
END//
DELIMITER ;

CALL assert_progression_v2_rollback_safe();
DROP PROCEDURE assert_progression_v2_rollback_safe;

DROP TABLE player_xp_claims;

ALTER TABLE player_xp_events
  DROP INDEX uq_player_xp_entity_mode,
  DROP INDEX idx_player_xp_mode_daily,
  ADD UNIQUE KEY uq_player_xp_entity (user_id, event_type, entity_type, entity_id),
  DROP COLUMN game_mode;
