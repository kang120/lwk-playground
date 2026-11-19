CREATE TABLE `tracker_points` (
  `sequence` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `id` text NOT NULL,
  `device` text NOT NULL,
  `observed_at` integer NOT NULL,
  `latitude` real NOT NULL,
  `longitude` real NOT NULL,
  `accuracy` real,
  `received_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tracker_points_id_unique` ON `tracker_points` (`id`);
--> statement-breakpoint
CREATE INDEX `tracker_points_device_time_idx` ON `tracker_points` (`device`, `observed_at`);
