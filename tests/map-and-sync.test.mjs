import test from 'node:test';
import assert from 'node:assert/strict';
import { describeLocationSync, latestReceivedAt } from '../src/location-sync.js';
import { MAP_STYLES, watchBasemapTheme } from '../src/basemap.js';

test('late offline locations show backend receipt time, not GPS fix time or page refresh time', () => {
  const received = '2026-11-19T12:00:00.000Z';
  const points = [
    { timestamp: '2026-11-19T11:00:00Z', receivedAt: '2026-11-19T11:01:00Z' },
    { timestamp: '2026-11-18T01:00:00Z', receivedAt: received },
    { timestamp: '2026-11-20T01:00:00Z', receivedAt: 'invalid' },
  ];
  const at=latestReceivedAt(points);
  assert.equal(at,Date.parse(received));
  for(const confirmed of [true,false]){
    const label=describeLocationSync({at,confirmed,error:''}, date=>date.toISOString());
    assert.equal(label.dateTime,received);
    assert.equal(label.text,received+(confirmed?'':' (last known)'));
  }
  assert.equal(latestReceivedAt([]),null);
  assert.equal(latestReceivedAt([{ timestamp: '2026-11-20T01:00:00Z' }]),null);
});

test('cached and unavailable sync times stay honest while offline, including first visit with no data', () => {
  const at=Date.parse('2026-11-19T12:00:00Z');
  assert.match(describeLocationSync({at,confirmed:true,error:'Offline'},()=> '12:00').text,/last known/);
  assert.equal(describeLocationSync({at:null,confirmed:false,error:'Offline'}).text,'Unavailable');
  assert.equal(describeLocationSync({at:null,confirmed:true,error:''}).text,'No locations received yet');
  assert.equal(describeLocationSync({at:null,confirmed:false,error:''}).text,'Checking...');
});

test('theme changes switch styles on the same map and release the observer on cleanup', () => {
  const calls=[],root={dataset:{theme:'light'}};
  let callback,disconnected=false;
  class Observer{
    constructor(fn){callback=fn;}
    observe(target,options){assert.equal(target,root);assert.deepEqual(options.attributeFilter,['data-theme']);}
    disconnect(){disconnected=true;}
  }
  const gl={setStyle:(...args)=>calls.push(args)};
  const stop=watchBasemapTheme(gl,root,Observer);
  callback();assert.equal(calls.length,0);
  root.dataset.theme='dark';callback();
  assert.deepEqual(calls,[[MAP_STYLES.dark,{diff:false}]]);
  root.dataset.theme='light';callback();
  assert.equal(calls[1][0],MAP_STYLES.light);
  stop();assert.equal(disconnected,true);
});
