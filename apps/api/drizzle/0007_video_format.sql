ALTER TABLE `content` ADD `format` text;--> statement-breakpoint
ALTER TABLE `content_item` ADD `cover_key` text;--> statement-breakpoint
-- Existing videos with at most one episode become movies; the rest are series.
UPDATE `content` SET `format` = CASE
	WHEN (SELECT count(*) FROM `content_item` WHERE `content_item`.`content_id` = `content`.`id`) <= 1 THEN 'movie'
	ELSE 'series'
END
WHERE `type` = 'video';
