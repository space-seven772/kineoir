CREATE TABLE `membership_grant` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`level_id` text NOT NULL,
	`days` integer NOT NULL,
	`source` text NOT NULL,
	`ref_id` text,
	`operator_id` text,
	`note` text,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`level_id`) REFERENCES `membership_level`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `membership_grant_user_idx` ON `membership_grant` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `membership_level` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`rank` integer NOT NULL,
	`description` text,
	`benefits` text,
	`color` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `membership_level_rank_unique` ON `membership_level` (`rank`);--> statement-breakpoint
CREATE TABLE `membership_plan` (
	`id` text PRIMARY KEY NOT NULL,
	`level_id` text NOT NULL,
	`name` text NOT NULL,
	`duration_days` integer NOT NULL,
	`price_cents` integer NOT NULL,
	`original_price_cents` integer,
	`enabled` integer DEFAULT true NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`level_id`) REFERENCES `membership_level`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `membership_plan_level_idx` ON `membership_plan` (`level_id`);--> statement-breakpoint
CREATE TABLE `redeem_code` (
	`code` text PRIMARY KEY NOT NULL,
	`plan_id` text,
	`level_id` text NOT NULL,
	`days` integer NOT NULL,
	`batch` text NOT NULL,
	`used_by` text,
	`used_at` integer,
	`expires_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `membership_plan`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`level_id`) REFERENCES `membership_level`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`used_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `redeem_code_batch_idx` ON `redeem_code` (`batch`);--> statement-breakpoint
CREATE INDEX `redeem_code_level_idx` ON `redeem_code` (`level_id`);--> statement-breakpoint
CREATE TABLE `user_membership` (
	`user_id` text NOT NULL,
	`level_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`user_id`, `level_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`level_id`) REFERENCES `membership_level`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `user_membership_level_idx` ON `user_membership` (`level_id`);--> statement-breakpoint
ALTER TABLE `content` ADD `level_id` text REFERENCES membership_level(id);--> statement-breakpoint
ALTER TABLE `content` ADD `free_item_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `content_item` ADD `preview_key` text;--> statement-breakpoint
-- Default levels and VIP1 plans; all editable in the admin. Prices are in cents.
INSERT INTO `membership_level` (`id`, `name`, `rank`, `description`, `benefits`, `color`) VALUES
	('level-free', '普通会员', 0, '注册即可观看免费内容', '免费影片与试看' || char(10) || '会员剧集前几集免费', NULL),
	('level-vip1', '标准会员', 10, '解锁 VIP 电影与常规会员剧集', '解锁普通 VIP 电影' || char(10) || '解锁常规会员剧集' || char(10) || '会员专属标识', '#f59e0b');--> statement-breakpoint
INSERT INTO `membership_plan` (`id`, `level_id`, `name`, `duration_days`, `price_cents`, `original_price_cents`, `sort`) VALUES
	('plan-vip1-month', 'level-vip1', '月卡', 30, 2500, NULL, 1),
	('plan-vip1-quarter', 'level-vip1', '季卡', 90, 6800, 7500, 2),
	('plan-vip1-year', 'level-vip1', '年卡', 365, 24800, 30000, 3);
