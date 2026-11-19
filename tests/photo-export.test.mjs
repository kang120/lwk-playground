import test from 'node:test';
import assert from 'node:assert/strict';
import { canSharePhoto, isAppleTouchDevice, originalPhotoFile, shareOriginalPhoto } from '../src/photo-export.js';

test('saving outside the app preserves original image bytes, type, name and capture time', async () => {
  const bytes = Uint8Array.from([255, 216, 255, 225, 0, 6, 69, 120, 105, 102, 255, 217]);
  const original = new File([bytes], 'IMG_1001.JPG', { type: 'image/jpeg', lastModified: 1795017600000 });
  const file = originalPhotoFile({ blob: original, name: original.name, type: original.type });
  assert.equal(file.name, original.name);
  assert.equal(file.type, original.type);
  assert.equal(file.lastModified, original.lastModified);
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes);
  assert.equal(originalPhotoFile({ blob: original, name: 'folder/photo' }).name, 'folder_photo.jpg');
});

test('sharing passes only the prepared original and starts synchronously during the tap', async () => {
  const file = originalPhotoFile({ blob: new Blob(['original'], { type: 'image/png' }) });
  let started = false, finish;
  const device = {
    canShare: data => { assert.deepEqual(data, { files: [file] }); return true; },
    share: data => { started = true; assert.deepEqual(data, { files: [file] }); return new Promise(resolve => { finish = resolve; }); },
  };
  const result = shareOriginalPhoto(file, device);
  assert.equal(started, true);
  finish();
  assert.equal(await result, 'shared');
});

test('cancelling the iPhone share sheet is harmless and permission failures allow retry', async () => {
  const file = originalPhotoFile({ blob: new Blob(['original'], { type: 'image/png' }) });
  const device = { canShare: () => true, share: () => Promise.reject(new DOMException('Cancelled', 'AbortError')) };
  assert.equal(await shareOriginalPhoto(file, device), 'cancelled');
  device.share = () => Promise.reject(new DOMException('No activation', 'NotAllowedError'));
  await assert.rejects(shareOriginalPhoto(file, device), /Try again, download the original/);
  assert.equal(await file.text(), 'original');
});

test('unsupported browsers never attempt sharing and iPad desktop mode gets Photos guidance', async () => {
  const file = originalPhotoFile({ blob: new Blob(['original'], { type: 'image/png' }) });
  const device = { canShare: () => false, share: () => assert.fail('Unsupported files must not be shared') };
  assert.equal(canSharePhoto(file, device), false);
  await assert.rejects(shareOriginalPhoto(file, device), /Download the original/);
  assert.equal(canSharePhoto(file, {}), false);
  assert.equal(canSharePhoto(file, { ...device, canShare: () => { throw new Error('Policy denied'); } }), false);
  assert.equal(isAppleTouchDevice({ userAgent: 'iPhone' }), true);
  assert.equal(isAppleTouchDevice({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 }), true);
  assert.equal(isAppleTouchDevice({ userAgent: 'Windows', maxTouchPoints: 5 }), false);
});
