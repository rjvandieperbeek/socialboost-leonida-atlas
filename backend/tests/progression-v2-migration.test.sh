#!/usr/bin/env bash
set -euo pipefail
set -x

: "${DB_HOST:?DB_HOST is required}"
: "${DB_PORT:?DB_PORT is required}"
: "${DB_NAME:?DB_NAME is required}"
: "${DB_USER:?DB_USER is required}"
: "${DB_PASSWORD:?DB_PASSWORD is required}"

if [[ "$DB_NAME" != "sb_playerhub_test" ]]; then
  echo "Refusing to run schema test outside disposable sb_playerhub_test."
  exit 2
fi

export MYSQL_PWD="$DB_PASSWORD"
mysql_cmd=(mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" --database="$DB_NAME" --batch --skip-column-names)

sql() {
  "${mysql_cmd[@]}" "$@"
}

echo '[1/7] Create disposable baseline schema.'
# CI creates a fresh disposable database. Recreate only the minimal parent
# table required by migration 003; all progression tables come from 003 itself.
sql <<'SQL'
CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO users (id) VALUES (1), (2);
SQL

echo '[2/7] Apply baseline migration 003.'
mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" "$DB_NAME" < backend/database/migrations/003_progression_ledger.sql

echo '[3/7] Seed legacy Story Mode ledger event.'
legacy_key="$(printf '%s' 'discovery|scoped_map_discovery|same-canonical-map' | sha256sum | awk '{print $1}')"
sql -e "INSERT INTO player_xp_events (user_id,event_type,entity_type,entity_id,xp_awarded,period_date,idempotency_key) VALUES (1,'discovery','scoped_map_discovery','same-canonical-map',10,UTC_DATE(),'$legacy_key');"

echo '[4/7] Apply Progression v2 candidate migration 004.'
mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" "$DB_NAME" < backend/database/migrations/004_progression_claims.sql
echo '[4b/7] Apply XP source attribution migration 010.'
mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" "$DB_NAME" < backend/database/migrations/010_progress_source_attribution.sql

story_mode="$(sql -e "SELECT game_mode FROM player_xp_events WHERE user_id=1 AND entity_id='same-canonical-map' LIMIT 1;")"
[[ "$story_mode" == "story_mode" ]]

stored_legacy_key="$(sql -e "SELECT idempotency_key FROM player_xp_events WHERE user_id=1 AND entity_id='same-canonical-map' LIMIT 1;")"
[[ "$stored_legacy_key" == "$legacy_key" ]]

online_key="$(printf '%s' 'gta_online|discovery|scoped_map_discovery|same-canonical-map' | sha256sum | awk '{print $1}')"
sql -e "INSERT INTO player_xp_events (user_id,game_mode,event_type,entity_type,entity_id,xp_awarded,period_date,idempotency_key) VALUES (1,'gta_online','discovery','scoped_map_discovery','same-canonical-map',10,UTC_DATE(),'$online_key');"
both_key="$(printf '%s' 'both|daily_mission_reward|mission|mode-both' | sha256sum | awk '{print $1}')"
sql -e "INSERT INTO player_xp_events (user_id,game_mode,event_type,entity_type,entity_id,xp_awarded,period_date,idempotency_key) VALUES (1,'both','daily_mission_reward','mission','mode-both',15,UTC_DATE(),'$both_key');"

# The same mission period can be independently represented in each scope.
sql -e "INSERT INTO player_missions (user_id,mission_id,game_mode,period_key) VALUES (1,'same-mission','story_mode','2026-W50'),(1,'same-mission','gta_online','2026-W50'),(1,'same-mission','both','2026-W50');"
mission_modes="$(sql -e "SELECT COUNT(DISTINCT game_mode) FROM player_missions WHERE user_id=1 AND mission_id='same-mission';")"
[[ "$mission_modes" == "3" ]]

# Character is deliberately excluded from the claim's unique identity:
# the first Story Mode discovery creates the one account-wide claim.
sql -e "INSERT INTO player_xp_claims (user_id,game_mode,event_type,entity_type,canonical_id,character_scope,xp_value,status) VALUES (1,'story_mode','discovery','scoped_map_discovery','same-canonical-map','jason',10,'pending');"
sql -e "INSERT IGNORE INTO player_xp_claims (user_id,game_mode,event_type,entity_type,canonical_id,character_scope,xp_value,status) VALUES (1,'story_mode','discovery','scoped_map_discovery','same-canonical-map','lucia',10,'pending');"
sql -e "INSERT INTO player_xp_claims (user_id,game_mode,event_type,entity_type,canonical_id,character_scope,xp_value,status) VALUES (1,'gta_online','discovery','scoped_map_discovery','same-canonical-map','online',10,'pending');"

story_claims="$(sql -e "SELECT COUNT(*) FROM player_xp_claims WHERE user_id=1 AND game_mode='story_mode' AND canonical_id='same-canonical-map';")"
online_claims="$(sql -e "SELECT COUNT(*) FROM player_xp_claims WHERE user_id=1 AND game_mode='gta_online' AND canonical_id='same-canonical-map';")"
[[ "$story_claims" == "1" && "$online_claims" == "1" ]]
legacy_source_claims="$(sql -e "SELECT COUNT(*) FROM player_xp_claims WHERE user_id=1 AND source_system='legacy_import';")"
[[ "$legacy_source_claims" == "2" ]]

xp_rows="$(sql -e "SELECT COUNT(*) FROM player_xp_events WHERE user_id=1 AND entity_id='same-canonical-map';")"
[[ "$xp_rows" == "2" ]]

echo '[5/7] Verify mode-scoped ledger and claim identities.'
# Invalid game-mode/character combinations must be rejected by the database.
if sql -e "INSERT INTO player_xp_claims (user_id,game_mode,event_type,entity_type,canonical_id,character_scope,xp_value,status) VALUES (1,'gta_online','discovery','scoped_map_discovery','invalid-scope','jason',10,'pending');" >/dev/null 2>&1; then
  echo "Invalid game-mode/character combination was accepted."
  exit 1
fi

php backend/tests/progression-v2-claims.integration.php

echo '[6/7] Verify a full MariaDB backup can be restored with XP claims intact.'
restore_db="sb_playerhub_restore_test"
dump_file="$(mktemp)"
trap 'rm -f "$dump_file"; mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" -e "DROP DATABASE IF EXISTS $restore_db;" >/dev/null 2>&1 || true' EXIT
mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" -e "DROP DATABASE IF EXISTS $restore_db; CREATE DATABASE $restore_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mariadb-dump --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" --databases "$DB_NAME" --single-transaction --routines --triggers --skip-comments > "$dump_file"
sed 's/`sb_playerhub_test`/`sb_playerhub_restore_test`/g' "$dump_file" | mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER"
source_events="$(sql -e "SELECT COUNT(*) FROM player_xp_events;")"
restored_events="$(mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" --database="$restore_db" --batch --skip-column-names -e "SELECT COUNT(*) FROM player_xp_events;")"
source_claims="$(sql -e "SELECT COUNT(*) FROM player_xp_claims;")"
restored_claims="$(mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" --database="$restore_db" --batch --skip-column-names -e "SELECT COUNT(*) FROM player_xp_claims;")"
source_missions="$(sql -e "SELECT COUNT(*) FROM player_missions;")"
restored_missions="$(mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" --database="$restore_db" --batch --skip-column-names -e "SELECT COUNT(*) FROM player_missions;")"
[[ "$source_events" == "$restored_events" && "$source_claims" == "$restored_claims" && "$source_missions" == "$restored_missions" ]]
restored_modes="$(mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" --database="$restore_db" --batch --skip-column-names -e "SELECT COUNT(DISTINCT game_mode) FROM player_xp_events;")"
[[ "$restored_modes" -ge 1 ]]
mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" -e "DROP DATABASE $restore_db;"
sql -e "DELETE FROM player_missions WHERE user_id=1 AND mission_id='same-mission' AND game_mode IN ('story_mode','gta_online');"

echo '[7/7] Clear disposable test claims and exercise guarded rollback.'
# Rollback is only safe before claims or GTA Online events exist.
sql -e "DELETE FROM player_xp_claims; DELETE FROM player_xp_events WHERE game_mode IN ('gta_online','both');"
mariadb --protocol=tcp --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" "$DB_NAME" < backend/database/rollbacks/004_progression_claims.rollback.sql

if sql -e "SHOW COLUMNS FROM player_xp_events LIKE 'game_mode';" | grep -q game_mode; then
  echo "Rollback left the game_mode column behind."
  exit 1
fi
old_index="$(sql -e "SHOW INDEX FROM player_xp_events WHERE Key_name='uq_player_xp_entity';")"
[[ -n "$old_index" ]]
retained_mission="$(sql -e "SELECT COUNT(*) FROM player_missions WHERE user_id=1 AND mission_id='same-mission';")"
[[ "$retained_mission" == "1" ]]

final_legacy_key="$(sql -e "SELECT idempotency_key FROM player_xp_events WHERE user_id=1 AND entity_id='same-canonical-map' LIMIT 1;")"
[[ "$final_legacy_key" == "$legacy_key" ]]

echo "Progression v2 migration and guarded rollback passed on disposable MariaDB."
