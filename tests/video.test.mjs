import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB, IDBObjectStore } from 'fake-indexeddb';
import { unzipSync, zipSync } from 'fflate';
import { MEDIA_ACCEPT, MAX_PHOTO_BYTES, MAX_VIDEO_BYTES, mediaInfo } from '../src/media.js';
import { savePhotoSelection } from '../src/photo-upload.js';
import { originalPhotoFile, shareOriginalPhoto } from '../src/photo-export.js';
import { createBackup, photoHash, readTripBackup } from '../src/backup.js';
import { deletePhotoFromPin, getAll, getBackupData, getPhoto, openDB, restoreTripBackup } from '../src/db.js';
globalThis.indexedDB = indexedDB;
const location = { lat: 64.14, lng: -21.94, accuracy: 6 };
const files = () => [new File(['original image bytes'], 'Scene.jpg', { type: 'image/jpeg' }), new File([Uint8Array.from([0,0,0,20,102,116,121,112,113,116,32,32,0,0,0,0,113,116,32,32])], 'Clip.MOV', { type: 'video/quicktime' }), new File(['original MP4 bytes'], 'Clip.mp4', { type: 'video/mp4' })];
async function clear() {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['photos', 'memories', 'sessions', 'trackerPoints', 'importedPoints'], 'readwrite');
    for (const name of ['photos', 'memories', 'sessions', 'trackerPoints', 'importedPoints']) tx.objectStore(name).clear();
    tx.oncomplete = resolve; tx.onerror = reject;
  });
}
const unzip = async blob => unzipSync(new Uint8Array(await blob.arrayBuffer()));
const zip = entries => new Blob([zipSync(entries, { level: 0 })], { type: 'application/zip' });

test('video formats include iPhone MOV and missing-MIME file picks while unsupported declarations remain rejected', () => {
  for (const [name, type] of [['a.MOV','video/quicktime'],['a.mp4','video/mp4'],['a.webm','video/webm'],['a.m4v','video/x-m4v']]) {
    assert.equal(mediaInfo({ name, type }).kind, 'video');
    assert.equal(mediaInfo({ name, type: '' }).type, type);
    assert.equal(mediaInfo({ name, type: 'application/octet-stream' }).type, type);
    assert.ok(MEDIA_ACCEPT.includes(type));
  }
  assert.equal(mediaInfo({ name: 'movie.mp4', type: 'image/svg+xml' }), null);
  assert.equal(mediaInfo({ name: 'movie.mp4', type: '__proto__' }), null);
  assert.equal(mediaInfo({ name: 'movie.exe', type: '' }), null);
  assert.equal(mediaInfo({ name: 'photo.jpg', type: 'image/jpeg' }).maxBytes, MAX_PHOTO_BYTES);
  assert.equal(mediaInfo({ name: 'movie.mov', type: 'video/quicktime' }).maxBytes, MAX_VIDEO_BYTES);
});

test('mixed photos and videos share one location and every original remains downloadable and shareable', async () => {
  await clear(); let fixes = 0;
  const originals = files();
  const result = await savePhotoSelection(originals, async () => { fixes++; return location; });
  assert.equal(fixes, 1); assert.equal(result.memory.photoIds.length, 3);
  for (const [index, item] of result.photos.entries()) {
    const saved = await getPhoto(item.id), original = originalPhotoFile(saved);
    assert.equal(original.name, originals[index].name);
    assert.equal(original.type, originals[index].type);
    assert.deepEqual(new Uint8Array(await original.arrayBuffer()), new Uint8Array(await originals[index].arrayBuffer()));
  }
  const video = originalPhotoFile(await getPhoto(result.photos[1].id));
  let shared;
  assert.equal(await shareOriginalPhoto(video, { canShare: () => true, share: data => { shared = data.files[0]; return Promise.resolve(); } }), 'shared');
  assert.equal(shared, video);
});

test('video limits reject the entire selection before GPS and empty MIME MOV is saved with its correct type', async () => {
  await clear();
  await assert.rejects(savePhotoSelection([files()[0], { name: 'Large.MOV', type: 'video/quicktime', size: MAX_VIDEO_BYTES + 1 }], () => assert.fail('No GPS for oversized media')), /250 MB/);
  assert.deepEqual(await getAll('photos'), []);
  const original = new File(['MOV original'], 'iPhone.MOV', { type: '' });
  const result = await savePhotoSelection([original], async () => location);
  const saved = await getPhoto(result.photos[0].id);
  assert.equal(saved.type, 'video/quicktime');
  assert.equal(await originalPhotoFile(saved).text(), 'MOV original');
});

test('video backups round-trip original bytes and merge without losing old photos or duplicating repeated imports', async () => {
  await clear();
  const selected = await savePhotoSelection(files(), async () => location);
  const backup = await createBackup(await getBackupData());
  const entries = await unzip(backup.blob), manifest = JSON.parse(new TextDecoder().decode(entries['iceland-backup.json']));
  assert.equal(manifest.version, 2);
  const videos = manifest.photos.filter(file => file.type.startsWith('video/'));
  assert.equal(videos.length, 2); assert.ok(videos.every(file => /^videos\/video-\d{6}\.(mov|mp4)$/.test(file.file)));
  const restored = await readTripBackup(backup.blob);
  await clear();
  const old = await savePhotoSelection([new File(['old'], 'Old.jpg', { type: 'image/jpeg' })], async () => location);
  await restoreTripBackup(restored, photoHash);
  const repeated = await restoreTripBackup(restored, photoHash);
  assert.equal(repeated.addedPhotos, 0);
  assert.equal((await getAll('photos')).length, 4); assert.equal((await getAll('memories')).length, 2);
  assert.equal(await (await getPhoto(old.photos[0].id)).blob.text(), 'old');
  for (const item of selected.photos) assert.equal(await photoHash((await getPhoto(item.id)).blob), await photoHash(item.blob));
  const remaining = await deletePhotoFromPin(selected.memory.id, selected.photos[1].id);
  assert.equal(remaining.find(pin => pin.id === selected.memory.id).photoIds.length, 2);
  assert.equal(await getPhoto(selected.photos[1].id), undefined);
});

test('old image-only backups stay version 1 and malformed or damaged video archives never import', async () => {
  await clear();
  await savePhotoSelection([files()[0]], async () => location);
  const old = await createBackup(await getBackupData());
  const oldEntries = await unzip(old.blob);
  assert.equal(JSON.parse(new TextDecoder().decode(oldEntries['iceland-backup.json'])).version, 1);
  assert.equal((await readTripBackup(old.blob)).photos.length, 1);
  await savePhotoSelection([files()[1]], async () => location);
  const backup = await createBackup(await getBackupData()), entries = await unzip(backup.blob);
  const manifest = JSON.parse(new TextDecoder().decode(entries['iceland-backup.json']));
  const video = manifest.photos.find(file => file.type.startsWith('video/'));
  const corrupt = { ...entries, [video.file]: entries[video.file].slice() }; corrupt[video.file][0] ^= 1;
  await assert.rejects(readTripBackup(zip(corrupt)), /damaged/);
  manifest.version = 1;
  await assert.rejects(readTripBackup(zip({ ...entries, 'iceland-backup.json': new TextEncoder().encode(JSON.stringify(manifest)) })), /invalid/);
  manifest.version = 2; video.type = 'image/jpeg';
  await assert.rejects(readTripBackup(zip({ ...entries, 'iceland-backup.json': new TextEncoder().encode(JSON.stringify(manifest)) })), /invalid/);
});

test('failure during a mixed photo/video save rolls back the entire group', async () => {
  await clear();
  const put = IDBObjectStore.prototype.put; let count = 0;
  IDBObjectStore.prototype.put = function(record, ...args) { if (this.name === 'photos' && ++count === 2) throw new DOMException('Storage full', 'QuotaExceededError'); return put.call(this, record, ...args); };
  try { await assert.rejects(savePhotoSelection(files(), async () => location), /Storage full/); }
  finally { IDBObjectStore.prototype.put = put; }
  assert.deepEqual(await getAll('photos'), []); assert.deepEqual(await getAll('memories'), []);
});
