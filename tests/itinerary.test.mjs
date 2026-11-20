import test from 'node:test';
import assert from 'node:assert/strict';
import { icelandDateKey, itinerary, itineraryDayIndex, safeItineraryLink, stopMapLink, stopReferenceLinks } from '../src/itinerary.js';

test('the initial plan retains all twelve dated days, important times, KIV stops and continuation links', () => {
  assert.equal(itinerary.source.sheet, 'Planning');
  assert.equal(itinerary.source.range, 'A10:O110');
  assert.deepEqual(Object.keys(itinerary), ['source', 'timeZone', 'days']);
  assert.equal(itinerary.days.length, 12);
  assert.equal(itinerary.days[0].date, '2026-11-20');
  assert.equal(itinerary.days.at(-1).date, '2026-12-01');
  assert.equal(itinerary.days.reduce((count, day) => count + day.stops.length, 0), 54);
  for (let index = 0; index < itinerary.days.length; index++) {
    const day = itinerary.days[index];
    assert.equal(day.number, index + 1);
    assert.equal(Date.parse(day.date) - Date.parse(itinerary.days[0].date), index * 86400000);
    assert.ok(day.stops.length > 0);
  }
  assert.deepEqual(itinerary.days[0].stops.map(stop => stop.time), ['14:30','15:30','16:00','17:00','17:30','18:30','21:00']);
  const goldenCircle = itinerary.days[1];
  assert.equal(goldenCircle.stops[0].sourceRows[0], 19);
  assert.equal(goldenCircle.stops[6].status, 'KIV');
  assert.equal(goldenCircle.stops.at(-1).kind, 'stay');
  const cave = itinerary.days[4].stops[0];
  assert.deepEqual(cave.sourceRows, [42, 43]);
  assert.equal(cave.links.length, 2);
  assert.equal(itinerary.days[10].stops[1].time, '15:00');
  assert.equal(itinerary.days[11].stops[0].time, '15:25');
});

test('today follows Iceland midnight even when a device is in Singapore or another timezone', () => {
  assert.equal(icelandDateKey(new Date('2026-11-20T23:59:59Z')), '2026-11-20');
  assert.equal(icelandDateKey(new Date('2026-11-21T00:00:00Z')), '2026-11-21');
  assert.equal(itineraryDayIndex(icelandDateKey(new Date('2026-11-21T00:15:00Z'))), 1);
});

test('day selection opens the current day and stays within the original dates before and after the trip', () => {
  assert.equal(itineraryDayIndex('2026-11-19'), 0);
  assert.equal(itineraryDayIndex('2026-11-20'), 0);
  assert.equal(itineraryDayIndex('2026-11-30'), 10);
  assert.equal(itineraryDayIndex('2026-12-01'), 11);
  assert.equal(itineraryDayIndex('2026-12-02'), 11);
});

test('map actions preserve original destinations and route links while rejecting unsafe references', () => {
  const stop = itinerary.days[1].stops[0];
  assert.equal(stopMapLink(stop), 'https://maps.app.goo.gl/XyQvtUPRhuQpGQ269?g_st=ic');
  assert.deepEqual(stopReferenceLinks(stop), []);
  const query = new URL(stopMapLink({ mapUrl: null, query: 'Ásbyrgi & waterfall' }));
  assert.equal(query.searchParams.get('query'), 'Ásbyrgi & waterfall, Iceland');
  assert.equal(stopMapLink({ mapUrl: null, query: null }), null);
  for (const url of ['javascript:alert(1)', 'data:text/html,hello', 'http://example.com', 'https://user:secret@example.com']) assert.equal(safeItineraryLink(url), null);
  assert.equal(stopReferenceLinks({ mapUrl: null, links: ['javascript:alert(1)', 'https://example.com/tour', 'https://example.com/tour'] }).length, 1);
  for (const number of [8, 9, 10]) assert.match(safeItineraryLink(itinerary.days[number - 1].routeUrl), /^https:\/\/www\.google\.com\/maps\/dir\//);
});
