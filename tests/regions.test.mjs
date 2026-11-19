import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS, initialRegion, inRegion, regionById, regionForLocation, sessionsInRegion } from '../src/regions.js';
import { focusRegion, resizeRegion } from '../src/map-view.js';
const iceland = regionById('iceland'), singapore = regionById('singapore');
const reykjavik = { lat: 64.1466, lng: -21.9426 }, marinaBay = { lat: 1.283, lng: 103.86 };

test('country areas select their own locations, including the coastal islands, and reject invalid points', () => {
  assert.equal(inRegion(reykjavik, iceland), true); assert.equal(inRegion(reykjavik, singapore), false);
  assert.equal(inRegion(marinaBay, singapore), true); assert.equal(inRegion(marinaBay, iceland), false);
  assert.equal(regionForLocation({ lat: 1.25, lng: 103.83 }), singapore);
  assert.equal(regionForLocation({ lat: 1.41, lng: 104.07 }), singapore);
  assert.equal(regionForLocation({ lat: 51.5, lng: -0.1 }), undefined);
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
  assert.equal(initialRegion({ getItem: () => null }), 'iceland');
  assert.equal(initialRegion({ getItem: () => 'removed-country' }), 'iceland');
  assert.equal(initialRegion({ getItem: () => { throw new Error('Blocked'); } }), 'iceland');
  assert.deepEqual(REGIONS.map(region => region.name), ['Iceland', 'Singapore']);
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
