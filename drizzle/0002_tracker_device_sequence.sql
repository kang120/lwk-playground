-- Seek to the first point for a device after the requested sequence.
CREATE INDEX IF NOT EXISTS tracker_points_device_sequence_idx
  ON tracker_points (device, sequence);
