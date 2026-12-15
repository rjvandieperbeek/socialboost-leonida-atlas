-- Rollback 006_leonida_plus.sql. Export required research aggregates before running.
SET FOREIGN_KEY_CHECKS=0;
DROP TABLE IF EXISTS leonida_plus_analytics_consents;
DROP TABLE IF EXISTS leonida_plus_rate_limits;
DROP TABLE IF EXISTS leonida_plus_events;
DROP TABLE IF EXISTS leonida_plus_poll;
DROP TABLE IF EXISTS leonida_plus_votes;
DROP TABLE IF EXISTS leonida_plus_waitlist;
SET FOREIGN_KEY_CHECKS=1;
ALTER TABLE users DROP COLUMN tier;
