import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPhotoPins } from '../src/photo-pins.js';
const pin = (id, lat, lng, photoIds = [id]) => ({ id, date: `2026-11-${id === 'first' ? '18' : '19'}T12:00:00Z`, location: { lat, lng }, photoIds });
const project = scale => location => ({ x: location.lng * scale, y: location.lat * scale });

test('coincident photo pins expose all originals, including multiple photos attached to one memory', () => {
  const memories = [pin('first', 64.14, -21.94, ['a', 'b']), pin('second', 64.14, -21.94, ['c']), pin('third', 64.14, -21.94, ['d'])];
  const saved = structuredClone(memories);
  for (const scale of [1, 100, 1000000]) {
    const groups = groupPhotoPins(memories, project(scale));
    assert.equal(groups.length, 1);
    assert.deepEqual(groups[0].photos.map(photo => photo.photoId), ['a', 'b', 'c', 'd']);
    assert.deepEqual(groups[0].photos.map(photo => photo.date), [memories[0].date, memories[0].date, memories[1].date, memories[2].date]);
  }
  assert.deepEqual(memories, saved);
});

test('slightly different GPS pins cannot conceal one another, and separate places split when zoomed in', () => {
  const memories = [pin('first', 64.14, -21.94), pin('nearby', 64.1401, -21.9399), pin('far', 65.7, -18.1)];
  const overview = groupPhotoPins(memories, project(100));
  assert.deepEqual(overview.map(group => group.photos.map(photo => photo.photoId)), [['first', 'nearby'], ['far']]);
  const zoomed = groupPhotoPins(memories, project(1000000));
  assert.equal(zoomed.length, 3);
  assert.deepEqual(zoomed.flatMap(group => group.photos.map(photo => photo.photoId)), ['first', 'nearby', 'far']);
});

test('every original remains reachable across zoom levels and dense overlapping pins', () => {
  const memories = Array.from({ length: 80 }, (_, index) => pin(`photo-${index}`, 64.14 + index * 0.0001, -21.94));
  for (const scale of [1, 1000, 100000, 1000000]) {
    const groups = groupPhotoPins(memories, project(scale));
    assert.equal(groups.flatMap(group => group.photos).length, 80);
    assert.equal(new Set(groups.flatMap(group => group.photos.map(photo => photo.photoId))).size, 80);
    for (const a of groups) for (const b of groups) {
      if (a !== b) assert.ok(Math.hypot(a.point.x - b.point.x, a.point.y - b.point.y) >= 44);
    }
  }
});

test('invalid locations and empty memories do not create unopenable pins', () => {
  assert.deepEqual(groupPhotoPins([pin('bad', 100, 10), pin('empty', 64, -21, []), { id: 'missing' }], project(100)), []);
  assert.deepEqual(groupPhotoPins([pin('first', 64, -21)], () => ({ x: NaN, y: 0 })), []);
});
