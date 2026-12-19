CREATE TABLE `content_tag` (
	`content_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`content_id`, `tag_id`),
	FOREIGN KEY (`content_id`) REFERENCES `content`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `content_tag_tag_idx` ON `content_tag` (`tag_id`);--> statement-breakpoint
CREATE TABLE `tag` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tag_type_name_idx` ON `tag` (`type`,`name`);--> statement-breakpoint
-- Seed default tags per content type.
INSERT OR IGNORE INTO `tag` (`id`, `type`, `name`, `sort`)
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6))), column1, column2, column3 FROM (VALUES
	('video', '纪录片', 1),
	('video', '电影', 2),
	('video', '动画', 3),
	('video', '综艺', 4),
	('video', '音乐', 5),
	('video', '科技', 6),
	('video', '旅行', 7),
	('video', '美食', 8),
	('video', '游戏', 9),
	('video', '体育', 10),
	('video', '搞笑', 11),
	('video', '知识', 12),
	('comic', '热血', 1),
	('comic', '恋爱', 2),
	('comic', '奇幻', 3),
	('comic', '冒险', 4),
	('comic', '悬疑', 5),
	('comic', '搞笑', 6),
	('comic', '校园', 7),
	('comic', '治愈', 8),
	('comic', '科幻', 9),
	('comic', '古风', 10),
	('comic', '都市', 11),
	('comic', '恐怖', 12),
	('novel', '玄幻', 1),
	('novel', '仙侠', 2),
	('novel', '都市', 3),
	('novel', '言情', 4),
	('novel', '历史', 5),
	('novel', '科幻', 6),
	('novel', '悬疑', 7),
	('novel', '武侠', 8),
	('novel', '游戏', 9),
	('novel', '军事', 10),
	('novel', '穿越', 11),
	('novel', '轻小说', 12),
	('drama', '甜宠', 1),
	('drama', '逆袭', 2),
	('drama', '霸总', 3),
	('drama', '重生', 4),
	('drama', '穿越', 5),
	('drama', '复仇', 6),
	('drama', '战神', 7),
	('drama', '古装', 8),
	('drama', '悬疑', 9),
	('drama', '家庭', 10),
	('drama', '都市', 11),
	('drama', '萌宝', 12)
);
--> statement-breakpoint
-- Move legacy JSON tags into the tag tables before dropping the column.
INSERT OR IGNORE INTO `tag` (`id`, `type`, `name`, `sort`)
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6))), c.`type`, trim(j.value), 100
FROM `content` c, json_each(c.`tags`) j
WHERE trim(j.value) <> ''
GROUP BY c.`type`, trim(j.value);
--> statement-breakpoint
INSERT OR IGNORE INTO `content_tag` (`content_id`, `tag_id`)
SELECT c.`id`, t.`id`
FROM `content` c, json_each(c.`tags`) j
JOIN `tag` t ON t.`type` = c.`type` AND t.`name` = trim(j.value);
--> statement-breakpoint
ALTER TABLE `content` DROP COLUMN `tags`;