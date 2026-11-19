import test from 'node:test';
import assert from 'node:assert/strict';
import { photoPopupLayout } from '../src/photo-layout.js';
import { combineRecordedPoints, mergeSession } from '../src/import-locations.js';
test('photo viewer dimensions fit narrow phones, landscape maps and larger screens', () => {
  for (const [width,height] of [[300,180],[355,320],[390,500],[1200,700]]) {
    const layout=photoPopupLayout(width,height);
    assert.ok(layout.width <= width-40);
    assert.ok(layout.maxHeight <= height-40);
    assert.ok(layout.frameHeight <= layout.maxHeight);
    assert.ok(layout.frameHeight <= 300);
  }
});
test('imported GPS deduplicates against subsequent backend sync without adopting archive cursor values', () => {
  const point={id:'same',device:'iphone',timestamp:'2026-11-19T01:00:00Z',lat:64,lng:-20};
  const imported=[{...point,sequence:999999},{...point,id:'different-id'}];
  const backend=[{...point,sequence:1}];
  assert.deepEqual(combineRecordedPoints(imported,backend),backend);
  const saved={id:'old',points:[point]};
  const incoming={id:'old',points:[point,{...point,lat:64.1,timestamp:'2026-11-19T02:00:00Z'}]};
  const merged=mergeSession(saved,incoming);
  assert.equal(merged.points.length,2);assert.equal(saved.points.length,1);
});
