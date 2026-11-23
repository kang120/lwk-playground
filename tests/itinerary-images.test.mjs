import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { itinerary } from '../src/itinerary.js';
import { itineraryImages, itineraryDayImages } from '../src/itinerary-images.js';

test('every original itinerary day and stop has a credited scene, with private stays labelled as area previews', () => {
  for (const day of itinerary.days) {
    assert.ok(itineraryDayImages[day.number], `Missing cover for day ${day.number}`);
    for (const stop of day.stops) {
      const scene = itineraryImages[stop.id];
      assert.ok(scene, `Missing scene for ${stop.name}`);
      for (const field of ['src','alt','caption','title','author','sourceUrl','license','licenseUrl']) assert.ok(typeof scene[field] === 'string' && scene[field].trim(), `Missing ${field} for ${stop.name}`);
      assert.match(scene.sourceUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      assert.match(scene.licenseUrl, /^https:\/\//);
      assert.match(scene.license, /^(CC BY|CC0|Public domain|PD)/i);
      if (stop.kind === 'stay') assert.equal(scene.representative, true, 'An area image must not pretend to show the booked property');
    }
  }
});

test('scene assets are real local JPEGs within the download budget, with no research files shipped', async () => {
  const scenes = [...Object.values(itineraryImages), ...Object.values(itineraryDayImages)];
  const unique = new Map(scenes.map(scene => [scene.src, scene]));
  const directory = resolve('public/assets/itinerary');
  let total = 0;
  assert.ok(unique.size >= itinerary.days.length);
  for (const [src] of unique) {
    assert.ok(src.startsWith('/assets/itinerary/') && !/[?#]/.test(src));
    const path = resolve('public', '.' + src);
    assert.ok(path.startsWith(directory + sep));
    const bytes = await readFile(path);
    assert.equal(bytes[0], 0xff); assert.equal(bytes[1], 0xd8); assert.equal(bytes[2], 0xff);
    assert.ok(bytes.length > 1000);
    total += bytes.length;
  }
  assert.ok(total < 4 * 1024 * 1024, `Scene photos use ${total} bytes`);
  assert.equal((await readdir(directory)).length, unique.size);
});
