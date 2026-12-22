CREATE TABLE `previews` (
	`pair` text PRIMARY KEY NOT NULL,
	`reader` text NOT NULL,
	`pub` text NOT NULL,
	`room` text,
	`wrapped` text,
	`frame` text,
	`updated` integer DEFAULT 0 NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`room`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `preview_expiry` ON `previews` (`expires`);--> statement-breakpoint
CREATE UNIQUE INDEX `sharing_room` ON `previews` (`room`);