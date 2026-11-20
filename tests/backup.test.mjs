import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB, IDBObjectStore } from 'fake-indexeddb';
import { unzipSync, zipSync } from 'fflate';
import { createBackup, fetchBackupLocations, photoHash, readTripBackup } from '../src/backup.js';
import { getAll, openDB, restoreTripBackup, savePhoto, saveTrackerPoints, deletePhotoFromPin } from '../src/db.js';
globalThis.indexedDB = indexedDB;
const encoder = new TextEncoder();
const memory = { id: 'pin-one', date: '2026-11-19T01:02:03.000Z', location: { lat: 64.14, lng: -21.94, accuracy: 7 }, photoIds: ['photo-one'] };
const bytes = new Uint8Array(600123).map((_, index) => index % 251);
const photo = { id: 'photo-one', name: 'Northern lights.jpg', type: 'image/jpeg', blob: new Blob([bytes], { type: 'image/jpeg' }) };
const point = { id: 'gps-one', sequence: 1, device: 'iphone', lat: 64.13, lng: -21.9, accuracy: 5, timestamp: memory.date, receivedAt: memory.date };
const source = () => ({ memories: [structuredClone(memory)], photos: [photo], trackerPoints: [point], sessions: [{ id: 'old-route', points: [{ lat: 64, lng: -20, timestamp: memory.date }] }] });
const original = await createBackup(source());
const unpack = async blob => unzipSync(new Uint8Array(await blob.arrayBuffer()));
const repack = entries => new Blob([zipSync(entries, { level: 0 })], { type: 'application/zip' });
async function clear() {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['memories', 'photos', 'sessions', 'trackerPoints', 'importedPoints'], 'readwrite');
    for (const name of ['memories', 'photos', 'sessions', 'trackerPoints', 'importedPoints']) tx.objectStore(name).clear();
    tx.oncomplete = resolve; tx.onerror = reject;
  });
}

test('upgrading an existing photo library adds import storage without changing saved photos or pins', async () => {
  const old = await new Promise((resolve,reject) => {
    const request=indexedDB.open('northbound-journal',2);
    request.onupgradeneeded=()=>{for(const name of ['memories','photos','sessions','trackerPoints'])request.result.createObjectStore(name,{keyPath:'id'});};
    request.onsuccess=()=>resolve(request.result);request.onerror=reject;
  });
  await new Promise((resolve,reject)=>{
    const tx=old.transaction(['memories','photos'],'readwrite');
    tx.objectStore('memories').put(memory);tx.objectStore('photos').put(photo);
    tx.oncomplete=resolve;tx.onerror=reject;
  });
  old.close();
  assert.deepEqual(await getAll('memories'),[memory]);
  assert.deepEqual(new Uint8Array(await (await getAll('photos'))[0].blob.arrayBuffer()),bytes);
  assert.deepEqual(await getAll('importedPoints'),[]);
  await clear();
});

test('portable ZIP preserves original bytes, pins, raw GPS timestamps and separate route geometry', async () => {
  const entries = await unpack(original.blob);
  const manifest = JSON.parse(new TextDecoder().decode(entries['iceland-backup.json']));
  assert.match(original.name, /^Iceland-backup-.*\.zip$/);
  assert.equal(original.locations, 2); assert.equal(original.photos, 1);
  assert.deepEqual(entries[manifest.photos[0].file], bytes);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(entries['locations.json'])).trackerPoints, [point]);
  const geo = JSON.parse(new TextDecoder().decode(entries['locations.geojson']));
  assert.equal(geo.type, 'FeatureCollection'); assert.equal(geo.features.length, 2);
  assert.deepEqual(geo.features[1].geometry.coordinates, [point.lng, point.lat]);
  const restored = await readTripBackup(original.blob);
  assert.deepEqual(restored.memories, [memory]);
  assert.equal(restored.photos[0].name, photo.name);
  assert.equal(restored.photos[0].blob.type, photo.type);
  assert.deepEqual(new Uint8Array(await restored.photos[0].blob.arrayBuffer()), bytes);
});

test('empty trip exports and imports without inventing photos or locations', async () => {
  const result = await createBackup({ memories: [], photos: [] });
  assert.equal(result.locations, 0); assert.equal(result.photos, 0);
  assert.deepEqual(await readTripBackup(result.blob), { memories: [], photos: [], trackerPoints: [], sessions: [] });
});

test('coarse OwnTracks accuracy survives a portable backup and import while malformed accuracy stays invalid', async () => {
  await clear();
  const coarse = { ...point, accuracy: 149000 };
  const result = await createBackup({ memories: [], photos: [], trackerPoints: [coarse], sessions: [] });
  const restored = await readTripBackup(result.blob);
  assert.equal(restored.trackerPoints[0].accuracy, 149000);
  await restoreTripBackup(restored, photoHash);
  assert.equal((await getAll('importedPoints'))[0].accuracy, 149000);
  assert.deepEqual(await getAll('trackerPoints'), []);
  for (const accuracy of [-1, '149000']) {
    const invalid = await createBackup({ memories: [], photos: [], trackerPoints: [{ ...coarse, accuracy }], sessions: [] });
    await assert.rejects(readTripBackup(invalid.blob), /invalid locations/);
  }
  await clear();
});

test('all backend pages are exported from cursor zero, independent of local cache', async () => {
  const cursors = [];
  const points = await fetchBackupLocations(() => {}, async after => {
    cursors.push(after);
    return after === 0 ? { points: [point], next: 1, hasMore: true } : { points: [{ ...point, id: 'delayed', sequence: 2 }], next: 2, hasMore: false };
  });
  assert.deepEqual(cursors, [0, 1]); assert.equal(points.length, 2);
  await assert.rejects(fetchBackupLocations(() => {}, async () => { throw new Error('Offline'); }), /Offline/);
});

test('corrupt, truncated, unsafe, compressed or unsupported backups fail validation', async () => {
  const entries = await unpack(original.blob);
  const manifest = JSON.parse(new TextDecoder().decode(entries['iceland-backup.json']));
  const photoPath = manifest.photos[0].file;
  const changed = { ...entries, [photoPath]: entries[photoPath].slice() };
  changed[photoPath][100] ^= 1;
  await assert.rejects(readTripBackup(repack(changed)), /damaged/);
  await assert.rejects(readTripBackup(original.blob.slice(0, -8)), /incomplete or invalid/);
  const missing = { ...entries }; delete missing[photoPath];
  await assert.rejects(readTripBackup(repack(missing)), /incomplete or invalid/);
  await assert.rejects(readTripBackup(repack({ ...entries, '../outside.jpg': new Uint8Array([1]) })), /incomplete or invalid/);
  await assert.rejects(readTripBackup(new Blob([zipSync(entries, { level: 6 })])), /incomplete or invalid/);
  manifest.memories[0].location.lat = 99;
  await assert.rejects(readTripBackup(repack({ ...entries, 'iceland-backup.json': encoder.encode(JSON.stringify(manifest)) })), /incomplete or invalid/);
  manifest.version = 99;
  await assert.rejects(readTripBackup(repack({ ...entries, 'iceland-backup.json': encoder.encode(JSON.stringify(manifest)) })), /incomplete or invalid/);
});

test('a missing original prevents a seemingly successful incomplete export', async () => {
  await assert.rejects(createBackup({ memories: [memory], photos: [] }), /missing/);
});

test('another device restores pins once, retains existing data, and never imports GPS into its sync cache', async () => {
  await clear();
  const otherPhoto = { ...photo, id: 'unrelated-photo' };
  const otherMemory = { ...memory, id: 'unrelated-pin', photoIds: [otherPhoto.id] };
  await savePhoto(otherMemory, otherPhoto);
  const data = await readTripBackup(original.blob);
  const first = await restoreTripBackup(data, photoHash);
  assert.equal(first.addedPhotos, 1); assert.deepEqual(first.addedMemories, [memory]);
  const second = await restoreTripBackup(data, photoHash);
  assert.equal(second.addedPhotos, 0); assert.equal(second.skippedPhotos, 1); assert.deepEqual(second.addedMemories, []);
  assert.equal((await getAll('photos')).length, 2); assert.equal((await getAll('memories')).length, 2);
  assert.equal((await getAll('trackerPoints')).length, 0); assert.equal((await getAll('sessions')).length, 1); assert.equal((await getAll('importedPoints')).length, 1);
  assert.equal(first.addedLocations, 2); assert.equal(second.addedLocations, 0);
});

test('same ID with different existing bytes or pin coordinates is rejected without replacement', async () => {
  await clear();
  const data = await readTripBackup(original.blob);
  await savePhoto(memory, { ...photo, blob: new Blob(['different']) });
  await assert.rejects(restoreTripBackup(data, photoHash), /conflicts with a photo/);
  assert.equal(await (await getAll('photos'))[0].blob.text(), 'different');
  await clear();
  await savePhoto({ ...memory, location: { ...memory.location, lat: 65 } }, photo);
  await assert.rejects(restoreTripBackup(data, photoHash), /conflicts with an existing photo pin/);
  assert.equal((await getAll('memories'))[0].location.lat, 65);
});

test('a storage failure rolls back both original photo and pin', async () => {
  await clear();
  const data = await readTripBackup(original.blob);
  const add = IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.add = function(record, ...args) {
    if (this.name === 'memories') throw new DOMException('Storage full', 'QuotaExceededError');
    return add.call(this, record, ...args);
  };
  try { await assert.rejects(restoreTripBackup(data, photoHash), /storage is full/); }
  finally { IDBObjectStore.prototype.add = add; }
  assert.deepEqual(await getAll('photos'), []); assert.deepEqual(await getAll('memories'), []);
  assert.deepEqual(await getAll('sessions'), []); assert.deepEqual(await getAll('importedPoints'), []);
});

test('overlapping backups concatenate new GPS and route points while keeping existing photos and sync cursors', async () => {
  await clear();
  const first = await readTripBackup(original.blob);
  await saveTrackerPoints([point]);
  let result = await restoreTripBackup(first, photoHash);
  assert.equal(result.addedPoints.length, 0);
  const more = source();
  more.trackerPoints = [point, { ...point, id: 'gps-two', sequence: 999999, lat: 64.2, timestamp: '2026-11-19T02:00:00Z' }];
  more.sessions[0].points.push({ lat: 64.05, lng: -20, timestamp: '2026-11-19T03:00:00Z' });
  const second = await readTripBackup((await createBackup(more)).blob);
  result = await restoreTripBackup(second, photoHash);
  assert.equal(result.addedPhotos, 0); assert.equal(result.addedLocations, 2);
  assert.equal((await getAll('sessions'))[0].points.length, 2);
  assert.equal((await getAll('trackerPoints'))[0].sequence, 1);
  assert.equal((await getAll('importedPoints'))[0].sequence, 999999);
  result = await restoreTripBackup(second, photoHash);
  assert.equal(result.addedLocations, 0); assert.equal(result.addedPhotos, 0);
  assert.deepEqual(new Uint8Array(await (await getAll('photos'))[0].blob.arrayBuffer()), bytes);
});

test('invalid location data prevents the entire backup import before any photos change', async () => {
  await clear();
  const entries = await unpack(original.blob);
  const bad = { version: 1, trackerPoints: [{ ...point, lat: 95 }], sessions: [] };
  entries['locations.json'] = encoder.encode(JSON.stringify(bad));
  await assert.rejects(readTripBackup(repack(entries)), /invalid locations/);
  assert.deepEqual(await getAll('photos'), []); assert.deepEqual(await getAll('importedPoints'), []);
});

test('deleting one photo keeps other photos on the same pin and removes an empty pin only after its last photo', async () => {
  await clear();
  const second = { ...photo, id: 'photo-two' };
  await savePhoto({ ...memory, photoIds: [photo.id, second.id] }, photo);
  await savePhoto({ ...memory, photoIds: [photo.id, second.id] }, second);
  let remaining = await deletePhotoFromPin(memory.id, photo.id);
  assert.deepEqual(remaining[0].photoIds, [second.id]);
  assert.deepEqual((await getAll('photos')).map(photo=>photo.id), [second.id]);
  remaining = await deletePhotoFromPin(memory.id, second.id);
  assert.deepEqual(remaining, []); assert.deepEqual(await getAll('memories'), []); assert.deepEqual(await getAll('photos'), []);
});

test('deleting a shared photo from one pin preserves its original for the other pin', async () => {
  await clear();
  await savePhoto(memory, photo);
  await savePhoto({ ...memory, id: 'other-pin' }, photo);
  const remaining = await deletePhotoFromPin(memory.id, photo.id);
  assert.equal(remaining.length, 1); assert.equal(remaining[0].id, 'other-pin');
  assert.deepEqual(new Uint8Array(await (await getAll('photos'))[0].blob.arrayBuffer()), bytes);
});

test('failed deletion rolls back both the photo and its pin', async () => {
  await clear(); await savePhoto(memory, photo);
  const originalDelete = IDBObjectStore.prototype.delete;
  IDBObjectStore.prototype.delete = function(key) {
    if (this.name === 'photos') throw new Error('Write failed');
    return originalDelete.call(this, key);
  };
  try { await assert.rejects(deletePhotoFromPin(memory.id, photo.id), /Nothing was changed/); }
  finally { IDBObjectStore.prototype.delete = originalDelete; }
  assert.equal((await getAll('photos')).length, 1); assert.deepEqual((await getAll('memories'))[0], memory);
});

test('overlapping photo albums append new photos to the existing pin without replacing earlier attachments', async () => {
  await clear(); await savePhoto(memory,photo);
  const second={...photo,id:'photo-two',name:'Another.jpg'};
  const incoming=source();
  incoming.photos.push(second);incoming.memories[0].photoIds.push(second.id);
  const expanded=await readTripBackup((await createBackup(incoming)).blob);
  let result=await restoreTripBackup(expanded,photoHash);
  assert.equal(result.addedPhotos,1);
  assert.deepEqual((await getAll('memories'))[0].photoIds,[photo.id,second.id]);
  result=await restoreTripBackup(await readTripBackup(original.blob),photoHash);
  assert.equal(result.addedPhotos,0);
  assert.deepEqual((await getAll('memories'))[0].photoIds,[photo.id,second.id]);
  assert.equal((await getAll('photos')).length,2);
});
