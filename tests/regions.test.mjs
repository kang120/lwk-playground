import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LOCATIONS, MAP_VIEWS, REGIONS, initialRegion, inRegion, regionById, regionForLocation, sessionsInRegion } from '../src/regions.js';
import { focusAllLocations, focusRegion, fullPathBounds, resizeRegion } from '../src/map-view.js';
const iceland = regionById('iceland'), singapore = regionById('singapore');
const reykjavik = { lat: 64.1466, lng: -21.9426 }, marinaBay = { lat: 1.283, lng: 103.86 };
const urumqi = { lat: 43.825, lng: 87.617 }, centralBeijing = { lat: 39.914, lng: 116.391 };

test('country areas select their own locations, including the coastal islands, and reject invalid points', () => {
  assert.equal(inRegion(reykjavik, iceland), true); assert.equal(inRegion(reykjavik, singapore), false);
  assert.equal(inRegion(marinaBay, singapore), true); assert.equal(inRegion(marinaBay, iceland), false);
  assert.equal(regionForLocation({ lat: 1.25, lng: 103.83 }), singapore);
  assert.equal(regionForLocation({ lat: 1.41, lng: 104.07 }), singapore);
  assert.equal(regionForLocation({ lat: 51.5, lng: -0.1 }), undefined);
  assert.equal(regionForLocation(urumqi).id, 'xinjiang');
  assert.equal(regionForLocation(centralBeijing).id, 'beijing');
  assert.equal(inRegion(urumqi, regionById('beijing')), false);
  assert.equal(inRegion(centralBeijing, regionById('xinjiang')), false);
  for (const location of [null, { lat: NaN, lng: 103.8 }, { lat: 100, lng: 103.8 }]) assert.equal(inRegion(location, singapore), false);
});

test('filtering country routes splits at excluded points and preserves originals for backup', () => {
  const points = [reykjavik, { ...reykjavik, lat: 64.15 }, marinaBay, { ...marinaBay, lat: 1.3 }, { ...reykjavik, lat: 64.16 }, { lat: NaN, lng: -20 }, { ...reykjavik, lat: 64.17 }];
  const sessions = [{ id: 'mixed', source: 'browser', points }], saved = structuredClone(sessions);
  const north = sessionsInRegion(sessions, iceland);
  assert.deepEqual(north.map(session => session.points.length), [2, 1, 1]);
  assert.equal(new Set(north.map(session => session.id)).size, 3);
  assert.deepEqual(sessionsInRegion(sessions, singapore).map(session => session.points), [[points[2], points[3]]]);
  assert.deepEqual(sessions, saved);
});

test('country preference survives reload, with safe fallback when storage is blocked or outdated', () => {
  assert.equal(initialRegion({ getItem: () => 'singapore' }), 'singapore');
  assert.equal(initialRegion({ getItem: () => 'all' }), 'all');
  assert.equal(initialRegion({ getItem: () => null }), 'iceland');
  assert.equal(initialRegion({ getItem: () => 'removed-country' }), 'iceland');
  assert.equal(initialRegion({ getItem: () => { throw new Error('Blocked'); } }), 'iceland');
  assert.equal(initialRegion({ getItem: () => 'xinjiang' }), 'xinjiang');
  assert.equal(initialRegion({ getItem: () => 'beijing' }), 'beijing');
  assert.deepEqual(REGIONS.map(region => region.name), ['Iceland', 'Singapore', 'Xin Jiang', 'Bei Jing']);
  assert.deepEqual(MAP_VIEWS.map(region => region.name), ['Iceland', 'Singapore', 'Xin Jiang', 'Bei Jing', 'All locations']);
});

test('all locations retains the full route outside both country areas without joining gaps', () => {
  const london = { lat: 51.5, lng: -0.1 }, sydney = { lat: -33.87, lng: 151.21 };
  const points = [marinaBay, london, reykjavik, { lat: NaN, lng: 0 }, sydney];
  const sessions = [{ id: 'trip', points }, { id: 'separate-day', points: [london] }];
  const saved = structuredClone(sessions);
  const visible = sessionsInRegion(sessions, ALL_LOCATIONS);
  assert.deepEqual(visible.map(session => session.points), [points.slice(0, 3), [sydney], [london]]);
  assert.equal(inRegion(sydney, ALL_LOCATIONS), true);
  assert.equal(inRegion({ lat: 91, lng: 0 }, ALL_LOCATIONS), false);
  assert.equal(regionForLocation(london), undefined);
  assert.deepEqual(sessions, saved);
});

test('the full-trip extent includes GPS and photo-only places and ignores invalid coordinates', () => {
  const sessions = [{ points: Array.from({ length: 40320 }, () => marinaBay) }, { points: [reykjavik, { lat: 91, lng: 0 }] }];
  const memories = [{ location: { lat: -33.87, lng: 151.21 } }, { location: null }, { location: { lat: 0, lng: Infinity } }];
  assert.deepEqual(fullPathBounds(sessions, memories), [[-33.87, -21.9426], [64.1466, 151.21]]);
  assert.deepEqual(fullPathBounds([], [{ location: marinaBay }]), [[marinaBay.lat, marinaBay.lng], [marinaBay.lat, marinaBay.lng]]);
  assert.equal(fullPathBounds([{ points: [{ lat: NaN, lng: 0 }] }], []), null);
});

test('the Singapore to Iceland flight fixes are hidden without discarding local or other date records', () => {
  const outbound = { ...marinaBay, timestamp: '2026-11-19T12:00:00Z' };
  const transit = { ...urumqi, timestamp: '2026-11-19T17:00:00Z' };
  const offshore = { lat: 63.87, lng: -22.1, timestamp: '2026-11-20T13:00:00Z' };
  const southCoastFlight = { lat: 63.32, lng: -19.83, timestamp: '2026-11-20T13:03:00Z' };
  const arrival = { lat: 63.99, lng: -22.62, timestamp: '2026-11-20T14:00:00Z' };
  const coastalVisit = { ...offshore, timestamp: '2026-11-21T13:00:00Z' };
  const sessions = [{ id: 'trip', points: [outbound, transit, offshore, southCoastFlight, arrival, coastalVisit] }];
  assert.deepEqual(sessionsInRegion(sessions, ALL_LOCATIONS).map(({ points }) => points), [[outbound], [arrival, coastalVisit]]);
  assert.deepEqual(sessionsInRegion(sessions, iceland).flatMap(({ points }) => points), [arrival, coastalVisit]);
  const chinaVisit = { ...urumqi, timestamp: '2026-12-01T10:00:00Z' };
  assert.deepEqual(sessionsInRegion([{ id: 'chain', points: [transit, chinaVisit, centralBeijing] }], regionById('xinjiang')).flatMap(({ points }) => points), [chinaVisit]);
  assert.equal(sessions[0].points.length, 6);
});

function mapState() {
  return {
    minimum: 0, zoom: 0, restriction: null, center: null, popup: true, fitZoom: 6,
    stop() {}, closePopup() { this.popup = false; },
    getZoom() { return this.zoom; }, getMinZoom() { return this.minimum; },
    setMinZoom(value) { this.minimum = value; this.zoom = Math.max(this.zoom, value); },
    setMaxBounds(value) { this.restriction = value; },
    getBoundsZoom() { return Math.max(this.minimum, this.fitZoom); },
    setView(center, zoom) {
      // Emulate why leaving the old limits in place prevents country switching.
      this.center = this.restriction ? this.restriction.center : center;
      this.zoom = Math.max(this.minimum, zoom);
    },
    fitBounds(area, options) { this.fitOptions = options; this.setView(area.getCenter(), Math.min(this.fitZoom, options.maxZoom)); },
    fitWorld(options) { this.fitOptions = options; this.setView([0, 0], 1); },
  };
}
const bounds = center => ({ center, getCenter() { return center; }, pad() { return this; } });

test('switching countries resets old zoom and pan limits in both directions and closes stale galleries', () => {
  const map = mapState();
  for (const [region, zoom] of [[singapore, 11], [iceland, 6], [singapore, 11]]) {
    map.fitZoom = zoom; map.popup = true;
    const area = bounds(region.center);
    focusRegion(map, area);
    assert.deepEqual(map.center, region.center); assert.equal(map.zoom, zoom);
    assert.equal(map.minimum, zoom); assert.equal(map.restriction, area); assert.equal(map.popup, false);
  }
});

test('resizing recomputes a lower country minimum while preserving a deliberate close-up', () => {
  const map = mapState(), area = bounds(singapore.center);
  map.fitZoom = 11; focusRegion(map, area);
  map.fitZoom = 10; resizeRegion(map, area);
  assert.equal(map.minimum, 10); assert.equal(map.zoom, 10);
  map.zoom = 15; map.fitZoom = 11; resizeRegion(map, area);
  assert.equal(map.minimum, 11); assert.equal(map.zoom, 15);
});

test('the full map clears country restrictions, limits single-point zoom and supports an empty trip', () => {
  const map = mapState();
  map.fitZoom = 11; focusRegion(map, bounds(singapore.center));
  const full = bounds([32, 45]);
  map.fitZoom = 3; focusAllLocations(map, full);
  assert.equal(map.restriction, null); assert.equal(map.minimum, 0);
  assert.deepEqual(map.center, full.center); assert.equal(map.zoom, 3);
  assert.deepEqual(map.fitOptions.padding, [32, 32]);
  map.fitZoom = 20; focusAllLocations(map, bounds(marinaBay));
  assert.equal(map.zoom, 13);
  focusAllLocations(map, null);
  assert.deepEqual(map.center, [0, 0]); assert.equal(map.zoom, 1);
  map.fitZoom = 6; const country = bounds(iceland.center); focusRegion(map, country);
  assert.equal(map.restriction, country); assert.equal(map.minimum, 6);
});
