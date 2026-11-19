import { validLocation } from './model.js';
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 200;
const validDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const invalid = () => new Error('The backup contains invalid locations. Nothing was imported.');
export const pointIdentity = point => JSON.stringify([point.device || '', point.timestamp, point.lat, point.lng]);
export function validateBackupLocations(data) {
  if (data?.version !== 1 || !Array.isArray(data.trackerPoints) || !Array.isArray(data.sessions) || data.sessions.length > 20000) throw invalid();
  let total = data.trackerPoints.length;
  const cleanPoint = point => {
    if (!validLocation(point) || !validDate(point.timestamp) || (point.accuracy != null && (!Number.isFinite(point.accuracy) || point.accuracy < 0 || point.accuracy > 100000))) throw invalid();
    return { lat: point.lat, lng: point.lng, timestamp: new Date(point.timestamp).toISOString(), accuracy: point.accuracy ?? null };
  };
  const ids = new Set();
  const trackerPoints = data.trackerPoints.map(point => {
    const clean = cleanPoint(point);
    if (!validId(point.id) || ids.has(point.id) || typeof point.device !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(point.device)
      || (point.receivedAt != null && !validDate(point.receivedAt))) throw invalid();
    ids.add(point.id);
    return { ...clean, id: point.id, device: point.device,
      sequence: Number.isSafeInteger(point.sequence) && point.sequence >= 0 ? point.sequence : 0,
      ...(point.receivedAt != null ? { receivedAt: new Date(point.receivedAt).toISOString() } : {}),
    };
  });
  ids.clear();
  const sessions = data.sessions.map(session => {
    if (!validId(session.id) || ids.has(session.id) || !Array.isArray(session.points)) throw invalid();
    ids.add(session.id); total += session.points.length;
    if (total > 500000) throw invalid();
    return { id: session.id, source: 'backup', points: session.points.map(cleanPoint) };
  });
  if (total > 500000) throw invalid();
  return { trackerPoints, sessions };
}
export function combineRecordedPoints(imported, backend) {
  const result = [], ids = new Set(), identities = new Set();
  // Prefer the backend's copy; imported sequence numbers never enter its sync cache.
  for (const point of [...backend, ...imported]) {
    const key = pointIdentity(point);
    if (ids.has(point.id) || identities.has(key)) continue;
    ids.add(point.id); identities.add(key); result.push(point);
  }
  return result;
}
export function mergeSession(saved, incoming) {
  const points = [], seen = new Set();
  for (const point of [...(saved?.points || []), ...incoming.points]) {
    const key = pointIdentity(point);
    if (!seen.has(key)) { seen.add(key); points.push(point); }
  }
  points.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  return { ...(saved || incoming), points };
}
