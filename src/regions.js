import { validLocation } from './model.js';

export const REGIONS = [
  { id: 'iceland', name: 'Iceland', bounds: [[63.25, -24.9], [66.75, -13.1]], center: [64.9, -19], zoom: 6, outline: '/assets/iceland.geo.json' },
  { id: 'singapore', name: 'Singapore', bounds: [[1.15, 103.59], [1.48, 104.12]], center: [1.315, 103.855], zoom: 11, outline: '/assets/singapore.geo.json' },
  { id: 'xinjiang', name: 'Xin Jiang', bounds: [[34.35, 73.55], [49.25, 96.5]], center: [41.8, 85.025], zoom: 5, flag: 'china' },
  { id: 'beijing', name: 'Bei Jing', bounds: [[39.4, 115.35], [41.1, 117.55]], center: [40.25, 116.45], zoom: 9, flag: 'china' },
];
const flightRegions = REGIONS.filter(region => region.id === 'singapore' || region.id === 'iceland');
export const ALL_LOCATIONS = { id: 'all', name: 'All locations', center: [20, 0], zoom: 1 };
export const MAP_VIEWS = [...REGIONS, ALL_LOCATIONS];
export const regionById = id => MAP_VIEWS.find(region => region.id === id) || REGIONS[0];
// These are map areas including nearby coast and islands, not political border checks.
export function inRegion(location, region) {
  if (!validLocation(location)) return false;
  if (region.id === ALL_LOCATIONS.id) return true;
  const [[south, west], [north, east]] = region.bounds;
  return location.lat >= south && location.lat <= north && location.lng >= west && location.lng <= east;
}
export const regionForLocation = location => REGIONS.find(region => inRegion(location, region));

function isSingaporeIcelandTransit(point) {
  const day = typeof point.timestamp === 'string' ? point.timestamp.slice(0, 10) : '';
  if (day !== '2026-11-19' && day !== '2026-11-20') return false;
  const offshoreApproach = point.lat >= 63.25 && point.lat < 63.95
    && point.lng >= -22.25 && point.lng < -21.4;
  // Part of the November 20 flight falls inside the Iceland map's rectangular bounds.
  const southCoastFlight = day === '2026-11-20' && point.lat >= 63.25 && point.lat < 63.40
    && point.lng >= -20.06 && point.lng <= -19.55;
  return offshoreApproach || southCoastFlight || !flightRegions.some(region => inRegion(point, region));
}

export function sessionsInRegion(sessions, region) {
  const visible = [];
  for (const session of sessions) {
    let segment = [], part = 0;
    const flush = () => {
      if (segment.length) visible.push({ ...session, id: `${session.id}:${region.id}:${part++}`, points: segment });
      segment = [];
    };
    for (const point of session.points || []) {
      if (inRegion(point, region) && !isSingaporeIcelandTransit(point)) segment.push(point); else flush();
    }
    flush();
  }
  return visible;
}
export function initialRegion(storage) {
  try { return regionById(storage.getItem('iceland-map-region')).id; } catch { return REGIONS[0].id; }
}
