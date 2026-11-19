import test from 'node:test';
import assert from 'node:assert/strict';
import { bindPhotoViewer, PHOTO_MARKER_OPTIONS, photosStillOnPins } from '../src/photo-viewer.js';
import { combineRecordedPoints, mergeSession } from '../src/import-locations.js';
test('opening photos selects the screen viewer without opening a map popup or moving the camera', () => {
  const handlers=new Map(), opener={id:'pin'}, photos=[{photoId:'one',memoryId:'trip',date:'2026-11-19'}];
  let selected;
  const marker={
    on:(name,callback)=>handlers.set(name,callback),
    off:(name,callback)=>{assert.equal(handlers.get(name),callback);handlers.delete(name);},
    getElement:()=>opener,
    bindPopup:()=>{throw new Error('Photo pins must not use map popups');},
    openPopup:()=>{throw new Error('Photo pins must not use map popups');},
    panTo:()=>{throw new Error('Opening photos must not move the map');},
  };
  assert.equal(PHOTO_MARKER_OPTIONS.autoPanOnFocus,false);
  const remove=bindPhotoViewer(marker,photos,value=>{selected=value;});
  handlers.get('click')();
  assert.equal(selected.photos,photos);assert.equal(selected.opener,opener);
  remove();assert.equal(handlers.size,0);
});
test('deleting a photo updates the open gallery while retaining other images and shared pin attachments', () => {
  const selected=[{photoId:'a',memoryId:'first'},{photoId:'b',memoryId:'first'},{photoId:'a',memoryId:'second'}];
  const remaining=photosStillOnPins(selected,[{id:'first',photoIds:['b']},{id:'second',photoIds:['a']}]);
  assert.deepEqual(remaining,[selected[1],selected[2]]);
  assert.deepEqual(photosStillOnPins(selected,[]),[]);
  assert.equal(selected.length,3);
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
