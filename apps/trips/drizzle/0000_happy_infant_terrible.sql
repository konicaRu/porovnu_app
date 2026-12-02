CREATE TABLE `trips` (
	`id` text PRIMARY KEY NOT NULL,
	`access_hash` text NOT NULL,
	`data` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
