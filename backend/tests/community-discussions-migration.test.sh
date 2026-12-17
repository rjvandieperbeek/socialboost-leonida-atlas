#!/usr/bin/env bash
set -euo pipefail

: "${DB_HOST:=127.0.0.1}"
: "${DB_PORT:=3306}"
: "${DB_NAME:=sb_community_test}"
: "${DB_USER:=root}"
: "${DB_PASSWORD:=test-root-password}"

mysql_cmd=(mariadb --protocol=tcp -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" "-p$DB_PASSWORD" "$DB_NAME" --batch --skip-column-names)
"${mysql_cmd[@]}" -e "CREATE TABLE users (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, email VARCHAR(255) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;"

"${mysql_cmd[@]}" < backend/database/migrations/008_community_discussions.sql

results=$("${mysql_cmd[@]}" <<'SQL'
START TRANSACTION;
INSERT INTO users (email) VALUES ('community-a@example.invalid'),('community-b@example.invalid');
INSERT INTO player_community_posts (owner_user_id,category,title,body,status)
VALUES (1,'question','Waar is deze locatie?','Heeft iemand een tip?','published');
INSERT INTO player_community_comments (post_id,owner_user_id,body,status)
VALUES (1,2,'Ik help je graag.','published');
INSERT INTO player_community_reactions (post_id,user_id,reaction_type)
VALUES (1,2,'helpful');
INSERT INTO player_community_reactions (post_id,user_id,reaction_type)
VALUES (1,2,'love')
ON DUPLICATE KEY UPDATE reaction_type=VALUES(reaction_type);
INSERT INTO player_community_post_reports (reporter_user_id,post_id,comment_id,reason,details,status)
VALUES (2,1,1,'other','Schema round-trip test','pending');
INSERT INTO player_community_rate_limits (user_id,action_key,window_started_at,action_count)
VALUES (2,'discussion_post',UTC_TIMESTAMP(),1);
SELECT CASE WHEN (SELECT COUNT(*) FROM player_community_posts WHERE id=1)=1 THEN 'posts-ok' ELSE 'posts-failed' END;
SELECT CASE WHEN (SELECT COUNT(*) FROM player_community_comments WHERE id=1 AND post_id=1)=1 THEN 'comments-ok' ELSE 'comments-failed' END;
SELECT CASE WHEN (SELECT COUNT(*) FROM player_community_reactions WHERE post_id=1 AND user_id=2 AND reaction_type='love')=1 THEN 'reactions-ok' ELSE 'reactions-failed' END;
SELECT CASE WHEN (SELECT COUNT(*) FROM player_community_post_reports WHERE post_id=1 AND comment_id=1)=1 THEN 'reports-ok' ELSE 'reports-failed' END;
SELECT CASE WHEN (SELECT COUNT(*) FROM player_community_rate_limits WHERE user_id=2 AND action_key='discussion_post' AND action_count=1)=1 THEN 'rate-limits-ok' ELSE 'rate-limits-failed' END;
ROLLBACK;
SQL
)

for expected in posts-ok comments-ok reactions-ok reports-ok rate-limits-ok; do
  if ! grep -Fxq "$expected" <<<"$results"; then
    echo "Community schema assertion failed: expected $expected"
    printf '%s\n' "$results"
    exit 1
  fi
done
printf '%s\n' "$results"

echo "Community discussion migration and relationship round-trip passed."
