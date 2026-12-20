-- Counters in content_stats / comment.reply_count are kept by triggers so they change in the same
-- statement as the row they count (exact under concurrent requests, retries and FK cascades).
-- drizzle-kit does not track triggers: if it ever recreates one of these tables, re-create its triggers.
INSERT OR IGNORE INTO `content_stats` (`content_id`) SELECT `id` FROM `content`;
--> statement-breakpoint
CREATE TRIGGER `content_stats_on_content_insert` AFTER INSERT ON `content` BEGIN
	INSERT OR IGNORE INTO `content_stats` (`content_id`) VALUES (NEW.`id`);
END;
--> statement-breakpoint
CREATE TRIGGER `content_like_on_insert` AFTER INSERT ON `content_like` BEGIN
	UPDATE `content_stats` SET `like_count` = `like_count` + 1 WHERE `content_id` = NEW.`content_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `content_like_on_delete` AFTER DELETE ON `content_like` BEGIN
	UPDATE `content_stats` SET `like_count` = `like_count` - 1 WHERE `content_id` = OLD.`content_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `content_favorite_on_insert` AFTER INSERT ON `content_favorite` BEGIN
	UPDATE `content_stats` SET `favorite_count` = `favorite_count` + 1 WHERE `content_id` = NEW.`content_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `content_favorite_on_delete` AFTER DELETE ON `content_favorite` BEGIN
	UPDATE `content_stats` SET `favorite_count` = `favorite_count` - 1 WHERE `content_id` = OLD.`content_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `content_share_on_insert` AFTER INSERT ON `content_share` BEGIN
	UPDATE `content_stats` SET `share_count` = `share_count` + 1 WHERE `content_id` = NEW.`content_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `comment_on_insert` AFTER INSERT ON `comment` WHEN NEW.`status` = 'visible' BEGIN
	UPDATE `content_stats` SET `comment_count` = `comment_count` + 1 WHERE `content_id` = NEW.`content_id`;
	UPDATE `comment` SET `reply_count` = `reply_count` + 1 WHERE `id` = NEW.`parent_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `comment_on_hide` AFTER UPDATE OF `status` ON `comment` WHEN OLD.`status` = 'visible' AND NEW.`status` <> 'visible' BEGIN
	UPDATE `content_stats` SET `comment_count` = `comment_count` - 1 WHERE `content_id` = NEW.`content_id`;
	UPDATE `comment` SET `reply_count` = `reply_count` - 1 WHERE `id` = NEW.`parent_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `comment_on_show` AFTER UPDATE OF `status` ON `comment` WHEN OLD.`status` <> 'visible' AND NEW.`status` = 'visible' BEGIN
	UPDATE `content_stats` SET `comment_count` = `comment_count` + 1 WHERE `content_id` = NEW.`content_id`;
	UPDATE `comment` SET `reply_count` = `reply_count` + 1 WHERE `id` = NEW.`parent_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `comment_on_delete` AFTER DELETE ON `comment` WHEN OLD.`status` = 'visible' BEGIN
	UPDATE `content_stats` SET `comment_count` = `comment_count` - 1 WHERE `content_id` = OLD.`content_id`;
	UPDATE `comment` SET `reply_count` = `reply_count` - 1 WHERE `id` = OLD.`parent_id`;
END;
