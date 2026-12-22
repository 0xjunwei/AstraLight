CREATE TABLE `lenses` (
	`room` text PRIMARY KEY NOT NULL,
	`session` text NOT NULL,
	`invite` text,
	`writer` text,
	`pub` text NOT NULL,
	`wrapped` text,
	`packet` text,
	`seq` integer DEFAULT 0 NOT NULL,
	`updated` integer DEFAULT 0 NOT NULL,
	`watched` integer NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`room`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
