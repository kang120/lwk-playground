import { validLocation } from './model.js';
export function trackerSessions(points) {
  const grouped = new Map();
  for (const point of points) {
    if (!validLocation(point) || !Number.isFinite(Date.parse(point.timestamp))) continue;
    const key = `${point.device}:${point.timestamp.slice(0,10)}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(point);
  }
  const sessions = [];
  for (const [key, entries] of grouped) {
    entries.sort((a,b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.sequence - b.sequence);
    let segment = [];
    const flush = () => { if (segment.length) sessions.push({ id: `owntracks:${key}:${segment[0].id}`, source: 'owntracks', points: segment }); segment = []; };
    for (const point of entries) {
      if (point.accuracy != null && point.accuracy > 100) { flush(); continue; }
      if (segment.length && Date.parse(point.timestamp) - Date.parse(segment.at(-1).timestamp) > 30 * 60000) flush();
      segment.push(point);
    }
    flush();
  }
  return sessions;
}
export async function fetchTrackerPage(after, signal) {
  const response = await fetch(`/api/tracker/points?after=${after}`, { signal, cache: 'no-store', redirect: 'error' });
  if (!response.ok) {
    if (response.status === 401) throw new Error('Sign in again to sync your recorded path.');
    throw new Error('The path could not sync. Your last saved map is still available.');
  }
  const page = await response.json();
  if (!Array.isArray(page.points) || !Number.isSafeInteger(page.next) || (page.hasMore && page.next <= after)) throw new Error('The server returned an invalid route update.');
  return page;
}
