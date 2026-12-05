-- 문제 오류 신고 · 알림 골라 받기 · 주간 리그 · 지식의 탑 · 새 문제 유형(순서 맞추기, 짝 맞추기). V1~V15는 그대로 둔다.

-- 문제 오류 신고: 로그인하지 않은 사람도 신고할 수 있음(user_id NULL). 같은 회원은 같은 문제를 한 번만
CREATE TABLE question_reports (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 topic_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 question_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 body_hash BINARY(32) NOT NULL,
 body VARCHAR(400) NOT NULL,
 reason VARCHAR(10) NOT NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE KEY report_once(user_id,body_hash),
 KEY report_question(body_hash,created_at),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL,
 FOREIGN KEY(topic_id) REFERENCES topics(id),
 CONSTRAINT report_reason_ck CHECK(reason IN ('answer','explain','text'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 회원이 끈 푸시 알림 종류 (쉼표로 이음: battle,poke,team). 줄이 없으면 모두 받음
CREATE TABLE push_preferences (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 off_kinds VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 주간 리그: 한 주에 한 조(최대 20명), 티어 없이 등수만
CREATE TABLE league_groups (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 week_start DATE NOT NULL,
 seed_xp INT UNSIGNED NOT NULL,
 member_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
 KEY league_room(week_start,member_count),
 CONSTRAINT league_size_ck CHECK(member_count<=20)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE league_members (
 week_start DATE NOT NULL,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 group_id BIGINT NOT NULL,
 joined_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 reward_rank TINYINT UNSIGNED NULL,
 reward_gears SMALLINT UNSIGNED NULL,
 PRIMARY KEY(user_id,week_start),
 KEY league_group(group_id),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(group_id) REFERENCES league_groups(id) ON DELETE CASCADE,
 CONSTRAINT league_reward_ck CHECK(reward_gears IS NULL OR reward_gears<=100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 지식의 탑: 한 사람이 한 달에 한 번. floor = 지금까지 통과한 층, questions = 지금 도전 중인 층의 문제(정답 포함, 서버만 앎)
CREATE TABLE tower_runs (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 month CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 floor TINYINT UNSIGNED NOT NULL DEFAULT 0,
 lives TINYINT UNSIGNED NOT NULL DEFAULT 3,
 status VARCHAR(8) NOT NULL DEFAULT 'ready',
 questions JSON NULL,
 position TINYINT UNSIGNED NOT NULL DEFAULT 0,
 correct TINYINT UNSIGNED NOT NULL DEFAULT 0,
 seq SMALLINT UNSIGNED NOT NULL DEFAULT 0,
 last_answer TINYINT UNSIGNED NULL,
 last_response JSON NULL,
 used JSON NOT NULL,
 reward_gears SMALLINT UNSIGNED NOT NULL DEFAULT 0,
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 PRIMARY KEY(user_id,month),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 CONSTRAINT tower_status_ck CHECK(status IN ('ready','playing','cleared','over')),
 CONSTRAINT tower_range_ck CHECK(floor<=30 AND lives<=3 AND reward_gears<=300)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 계정에 보관하는 학습 진행에 '찜한 주제' 추가
ALTER TABLE user_progress DROP CHECK progress_name_ck;
ALTER TABLE user_progress ADD CONSTRAINT progress_name_ck CHECK(name IN ('exam','reviewDone','recall','certDates','favs'));

-- 새 문제 유형. order: 보기 4개를 순서대로, match: 앞 4개(용어)와 뒤 4개(설명)를 짝지음. 정답은 보기 번호 4개를 이은 정수
ALTER TABLE question_details
 DROP CHECK details_shape_ck,
 MODIFY type VARCHAR(5) CHARACTER SET ascii COLLATE ascii_bin NOT NULL;
ALTER TABLE question_details ADD CONSTRAINT details_shape_ck CHECK (
 (type='mc' AND choices IS NOT NULL AND JSON_TYPE(choices)='ARRAY' AND JSON_LENGTH(choices)=4 AND JSON_TYPE(answer)='INTEGER' AND CAST(JSON_UNQUOTE(answer) AS SIGNED) BETWEEN 0 AND 3)
 OR (type='ox' AND choices IS NULL AND JSON_TYPE(answer)='BOOLEAN')
 OR (type='order' AND choices IS NOT NULL AND JSON_TYPE(choices)='ARRAY' AND JSON_LENGTH(choices)=4 AND JSON_TYPE(answer)='INTEGER' AND CAST(JSON_UNQUOTE(answer) AS SIGNED) BETWEEN 123 AND 3210)
 OR (type='match' AND choices IS NOT NULL AND JSON_TYPE(choices)='ARRAY' AND JSON_LENGTH(choices)=8 AND JSON_TYPE(answer)='INTEGER' AND CAST(JSON_UNQUOTE(answer) AS SIGNED) BETWEEN 123 AND 3210)
);
