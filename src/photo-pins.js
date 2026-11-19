import { validLocation } from './model.js';

// Group pins by their visible footprint so slight GPS differences cannot hide photos.
// Recomputing at the new zoom lets separate places split back into individual pins.
export function groupPhotoPins(memories, project, radius = 44) {
  const groups = [];
  for (const memory of memories) {
    if (!validLocation(memory.location) || !Array.isArray(memory.photoIds) || !memory.photoIds.length) continue;
    const point = project(memory.location);
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    let group = groups.find(group => Math.hypot(group.point.x - point.x, group.point.y - point.y) < radius);
    if (!group) {
      group = { point, location: memory.location, photos: [] };
      groups.push(group);
    }
    for (const photoId of memory.photoIds) group.photos.push({ photoId, memoryId: memory.id, date: memory.date });
  }
  return groups;
}
