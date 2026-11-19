export function validLocation(point) {
  return point && Number.isFinite(point.lat) && Number.isFinite(point.lng)
    && point.lat >= -90 && point.lat <= 90 && point.lng >= -180 && point.lng <= 180;
}
export function distanceKm(a, b) {
  if (!validLocation(a) || !validLocation(b)) return 0;
  const rad = n => n * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
export function acceptPoint(previous, point) {
  if (!validLocation(point) || !Number.isFinite(point.accuracy) || point.accuracy > 100) return false;
  if (!previous) return true;
  return distanceKm(previous, point) >= 0.01
    || Date.parse(point.timestamp) - Date.parse(previous.timestamp) >= 30000;
}
export function totalDistance(sessions) {
  return sessions.reduce((total, session) => total + session.points.slice(1)
    .reduce((sum, point, index) => sum + distanceKm(session.points[index], point), 0), 0);
}
