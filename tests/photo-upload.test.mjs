import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB, IDBObjectStore } from 'fake-indexeddb';
import { savePhotoSelection } from '../src/photo-upload.js';
import { getAll, openDB } from '../src/db.js';
import { groupPhotoPins } from '../src/photo-pins.js';
import { createBackup, readTripBackup } from '../src/backup.js';

globalThis.indexedDB = indexedDB;
const location = { lat: 64.14, lng: -21.94, accuracy: 8 };
const images = () => [new File(['first original'], 'IMG.jpg', { type: 'image/jpeg' }), new File(['second original'], 'IMG.jpg', { type: 'image/jpeg' }), new File(['third original'], 'Sky.png', { type: 'image/png' })];
async function clear() {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['photos', 'memories'], 'readwrite');
    tx.objectStore('photos').clear(); tx.objectStore('memories').clear();
    tx.oncomplete = resolve; tx.onerror = reject;
  });
}

test('multiple selected photos use one GPS fix, preserve every original and stay accessible on one portable pin', async () => {
  await clear();
  let fixes = 0;
  const files = images();
  const result = await savePhotoSelection(files, async () => { fixes++; return location; });
  assert.equal(fixes, 1);
  assert.equal(result.memory.photoIds.length, 3);
  assert.equal(new Set(result.memory.photoIds).size, 3);
  assert.deepEqual(result.memory.location, location);
  const originals = new Map((await getAll('photos')).map(photo => [photo.id, photo]));
  for (const [index, id] of result.memory.photoIds.entries()) {
    assert.equal(await originals.get(id).blob.text(), await files[index].text());
    assert.equal(originals.get(id).name, files[index].name);
  }
  const memories = await getAll('memories');
  const pins = groupPhotoPins(memories, point => ({ x: point.lng, y: point.lat }));
  assert.equal(pins.length, 1);
  assert.deepEqual(pins[0].photos.map(photo => photo.photoId), result.memory.photoIds);
  const backup = await createBackup({ memories, photos: [...originals.values()] });
  const restored = await readTripBackup(backup.blob);
  assert.deepEqual(restored.memories[0].photoIds, result.memory.photoIds);
  assert.equal(restored.photos.length, 3);
});

test('cancelling and mixed invalid selections never request GPS or partly save files', async () => {
  await clear();
  const locate = () => assert.fail('Invalid selections must be rejected before GPS');
  assert.equal(await savePhotoSelection([], locate), null);
  for (const invalid of [new File(['text'], 'note.txt', { type: 'text/plain' }), new File([], 'empty.jpg', { type: 'image/jpeg' }), { name: 'large.jpg', type: 'image/jpeg', size: 40 * 1024 * 1024 + 1 }]) {
    await assert.rejects(savePhotoSelection([images()[0], invalid], locate), /No photos were saved/);
  }
  assert.deepEqual(await getAll('photos'), []);
  assert.deepEqual(await getAll('memories'), []);
});

test('a failed location fix leaves existing photos intact and saves none of the new selection', async () => {
  await clear();
  const saved = await savePhotoSelection([images()[0]], async () => location);
  await assert.rejects(savePhotoSelection(images(), async () => { throw new Error('GPS unavailable'); }), /GPS unavailable/);
  assert.deepEqual((await getAll('photos')).map(photo => photo.id), saved.memory.photoIds);
  assert.deepEqual(await getAll('memories'), [saved.memory]);
});

test('a write failure in the middle of the selection rolls back all new photos and keeps existing pins', async () => {
  await clear();
  const saved = await savePhotoSelection([images()[0]], async () => location);
  const put = IDBObjectStore.prototype.put;
  let writes = 0;
  IDBObjectStore.prototype.put = function(record, ...args) {
    if (this.name === 'photos' && ++writes === 2) throw new DOMException('Storage full', 'QuotaExceededError');
    return put.call(this, record, ...args);
  };
  try { await assert.rejects(savePhotoSelection(images(), async () => location), /Storage full/); }
  finally { IDBObjectStore.prototype.put = put; }
  assert.deepEqual((await getAll('photos')).map(photo => photo.id), saved.memory.photoIds);
  assert.deepEqual(await getAll('memories'), [saved.memory]);
});
