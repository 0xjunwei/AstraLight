CREATE TABLE `phones` (
	`room` text NOT NULL,
	`token` text NOT NULL,
	`id` integer NOT NULL,
	`touched` integer NOT NULL,
	`seen` integer DEFAULT -1 NOT NULL,
	PRIMARY KEY(`room`, `token`),
	FOREIGN KEY (`room`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `room_number` ON `phones` (`room`,`id`);--> statement-breakpoint
CREATE TABLE `rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`expires` integer NOT NULL,
	`rev` integer DEFAULT 0 NOT NULL,
	`starts` integer DEFAULT 0 NOT NULL,
	`cues` text DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `room_expiry` ON `rooms` (`expires`);