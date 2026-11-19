import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptPoint, totalDistance } from '../src/model.js';
const point = (lat, lng, seconds=0, accuracy=10) => ({lat,lng,accuracy,timestamp:new Date(Date.UTC(2026,6,1,12,0,seconds)).toISOString()});
test('routes never connect separate recording sessions', () => {
  const a=point(64,-21), b=point(64.01,-21), c=point(66,-14), d=point(66.01,-14);
  assert.ok(Math.abs(totalDistance([{points:[a,b]},{points:[c,d]}])-2.224)<0.01);
  assert.equal(totalDistance([{points:[a]},{points:[c]}]),0);
});
test('GPS rejects inaccurate or invalid fixes', () => {
  assert.equal(acceptPoint(null,point(64,-21,0,500)),false);
  assert.equal(acceptPoint(null,point(NaN,-21)),false);
  assert.equal(acceptPoint(null,point(100,-21)),false);
  assert.equal(acceptPoint(null,point(64,-21)),true);
});
test('GPS avoids tiny frequent jitter but retains movement and later fixes', () => {
  const first=point(64,-21);
  assert.equal(acceptPoint(first,point(64.00001,-21,2)),false);
  assert.equal(acceptPoint(first,point(64.001,-21,2)),true);
  assert.equal(acceptPoint(first,point(64,-21,31)),true);
});
