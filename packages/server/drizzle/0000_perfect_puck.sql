CREATE TABLE `card_stats` (
	`card_id` text PRIMARY KEY NOT NULL,
	`seen_count` integer DEFAULT 0 NOT NULL,
	`success_count` integer DEFAULT 0 NOT NULL,
	`partial_count` integer DEFAULT 0 NOT NULL,
	`fail_count` integer DEFAULT 0 NOT NULL,
	`last_seen_at` text,
	`last_grade` text,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`card_id`) REFERENCES `cards`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "card_stats_seen_total" CHECK("card_stats"."seen_count" = "card_stats"."success_count" + "card_stats"."partial_count" + "card_stats"."fail_count"),
	CONSTRAINT "card_stats_last_grade" CHECK("last_grade" IS NULL OR "last_grade" IN ('success', 'partial', 'fail'))
);
--> statement-breakpoint
CREATE TABLE `cards` (
	`id` text PRIMARY KEY NOT NULL,
	`entry_id` text NOT NULL,
	`mode` text NOT NULL,
	`retired_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `entries`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "cards_mode" CHECK("mode" IN ('romaji_to_kana', 'focus_meaning', 'writing'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cards_entry_mode_uq` ON `cards` (`entry_id`,`mode`);--> statement-breakpoint
CREATE INDEX `cards_active_idx` ON `cards` (`retired_at`);--> statement-breakpoint
CREATE TABLE `entries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`source_text` text NOT NULL,
	`segments` text NOT NULL,
	`reading` text NOT NULL,
	`romaji` text NOT NULL,
	`focus_start` integer NOT NULL,
	`focus_end` integer NOT NULL,
	`focus_text` text NOT NULL,
	`focus_answer` text,
	`translation` text,
	`focus_translation` text,
	`script` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "entries_focus_range" CHECK("entries"."focus_end" > "entries"."focus_start"),
	CONSTRAINT "entries_kind" CHECK("kind" IN ('kana', 'custom')),
	CONSTRAINT "entries_script" CHECK("script" IS NULL OR "script" IN ('hiragana', 'katakana'))
);
--> statement-breakpoint
CREATE INDEX `entries_user_kind_idx` ON `entries` (`user_id`,`kind`);--> statement-breakpoint
CREATE INDEX `entries_kana_idx` ON `entries` (`user_id`,`kind`,`script`,`source_text`);--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`card_id` text NOT NULL,
	`grade` text NOT NULL,
	`reviewed_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`card_id`) REFERENCES `cards`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "reviews_grade" CHECK("grade" IN ('success', 'partial', 'fail'))
);
--> statement-breakpoint
CREATE INDEX `reviews_card_idx` ON `reviews` (`card_id`,`reviewed_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text,
	`display_name` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
