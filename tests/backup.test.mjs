import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB, IDBObjectStore } from 'fake-indexeddb';
import { unzipSync, zipSync } from 'fflate';
import { createBackup, fetchBackupLocations, photoHash, readPhotoBackup } from '../src/backup.js';
import { getAll, openDB, restorePhotoBackup, savePhoto } from '../src/db.js';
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
    const tx = db.transaction(['memories', 'photos', 'sessions', 'trackerPoints'], 'readwrite');
    for (const name of ['memories', 'photos', 'sessions', 'trackerPoints']) tx.objectStore(name).clear();
    tx.oncomplete = resolve; tx.onerror = reject;
  });
}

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
  const restored = await readPhotoBackup(original.blob);
  assert.deepEqual(restored.memories, [memory]);
  assert.equal(restored.photos[0].name, photo.name);
  assert.equal(restored.photos[0].blob.type, photo.type);
  assert.deepEqual(new Uint8Array(await restored.photos[0].blob.arrayBuffer()), bytes);
});

test('empty trip exports and imports without inventing photos or locations', async () => {
  const result = await createBackup({ memories: [], photos: [] });
  assert.equal(result.locations, 0); assert.equal(result.photos, 0);
  assert.deepEqual(await readPhotoBackup(result.blob), { memories: [], photos: [] });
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
  await assert.rejects(readPhotoBackup(repack(changed)), /damaged/);
  await assert.rejects(readPhotoBackup(original.blob.slice(0, -8)), /incomplete or invalid/);
  const missing = { ...entries }; delete missing[photoPath];
  await assert.rejects(readPhotoBackup(repack(missing)), /incomplete or invalid/);
  await assert.rejects(readPhotoBackup(repack({ ...entries, '../outside.jpg': new Uint8Array([1]) })), /incomplete or invalid/);
  await assert.rejects(readPhotoBackup(new Blob([zipSync(entries, { level: 6 })])), /incomplete or invalid/);
  manifest.memories[0].location.lat = 99;
  await assert.rejects(readPhotoBackup(repack({ ...entries, 'iceland-backup.json': encoder.encode(JSON.stringify(manifest)) })), /incomplete or invalid/);
  manifest.version = 99;
  await assert.rejects(readPhotoBackup(repack({ ...entries, 'iceland-backup.json': encoder.encode(JSON.stringify(manifest)) })), /incomplete or invalid/);
});

test('a missing original prevents a seemingly successful incomplete export', async () => {
  await assert.rejects(createBackup({ memories: [memory], photos: [] }), /missing/);
});

test('another device restores pins once, retains existing data, and never imports GPS into its sync cache', async () => {
  await clear();
  const otherPhoto = { ...photo, id: 'unrelated-photo' };
  const otherMemory = { ...memory, id: 'unrelated-pin', photoIds: [otherPhoto.id] };
  await savePhoto(otherMemory, otherPhoto);
  const data = await readPhotoBackup(original.blob);
  const first = await restorePhotoBackup(data, photoHash);
  assert.equal(first.addedPhotos, 1); assert.deepEqual(first.addedMemories, [memory]);
  const second = await restorePhotoBackup(data, photoHash);
  assert.equal(second.addedPhotos, 0); assert.equal(second.skippedPhotos, 1); assert.deepEqual(second.addedMemories, []);
  assert.equal((await getAll('photos')).length, 2); assert.equal((await getAll('memories')).length, 2);
  assert.equal((await getAll('trackerPoints')).length, 0); assert.equal((await getAll('sessions')).length, 0);
});

test('same ID with different existing bytes or pin coordinates is rejected without replacement', async () => {
  await clear();
  const data = await readPhotoBackup(original.blob);
  await savePhoto(memory, { ...photo, blob: new Blob(['different']) });
  await assert.rejects(restorePhotoBackup(data, photoHash), /conflicts with a photo/);
  assert.equal(await (await getAll('photos'))[0].blob.text(), 'different');
  await clear();
  await savePhoto({ ...memory, location: { ...memory.location, lat: 65 } }, photo);
  await assert.rejects(restorePhotoBackup(data, photoHash), /conflicts with an existing photo pin/);
  assert.equal((await getAll('memories'))[0].location.lat, 65);
});

test('a storage failure rolls back both original photo and pin', async () => {
  await clear();
  const data = await readPhotoBackup(original.blob);
  const add = IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.add = function(record, ...args) {
    if (this.name === 'memories') throw new DOMException('Storage full', 'QuotaExceededError');
    return add.call(this, record, ...args);
  };
  try { await assert.rejects(restorePhotoBackup(data, photoHash), /storage is full/); }
  finally { IDBObjectStore.prototype.add = add; }
  assert.deepEqual(await getAll('photos'), []); assert.deepEqual(await getAll('memories'), []);
});
