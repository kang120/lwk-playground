import { mediaInfo } from './media.js';
// Prepare the original before a tap: iOS requires share() to run during user activation.
export function originalPhotoFile(photo) {
  if (!(photo?.blob instanceof Blob) || !photo.blob.size) throw new Error('This file is unavailable on this device.');
  const format = mediaInfo(photo);
  if (!format) throw new Error('This file format cannot be shared.');
  let name = (photo.name || `Trip-${format.kind === 'video' ? 'video' : 'photo'}.${format.extension}`).replaceAll(/[\\/\u0000-\u001f\u007f]/g, '_');
  if (!/\.(jpe?g|png|webp|gif|avif|mp4|mov|webm|m4v)$/i.test(name)) name += `.${format.extension}`;
  return new File([photo.blob], name, { type: format.type, lastModified: photo.blob.lastModified || Date.now() });
}

export function canSharePhoto(file, device = globalThis.navigator) {
  try { return !!file && typeof device?.share === 'function' && typeof device?.canShare === 'function' && device.canShare({ files: [file] }); }
  catch { return false; }
}

export function isAppleTouchDevice(device = globalThis.navigator) {
  return /iPhone|iPad|iPod/.test(device?.userAgent || '') || (device?.platform === 'MacIntel' && device?.maxTouchPoints > 1);
}

export async function shareOriginalPhoto(file, device = globalThis.navigator) {
  if (!canSharePhoto(file, device)) throw new Error('Sharing is unavailable here. Download the original file instead.');
  try {
    // Share only the original media file, without adding URLs or location text.
    await device.share({ files: [file] });
    // The browser cannot tell whether the user chose Photos or another destination.
    return 'shared';
  } catch (error) {
    if (error.name === 'AbortError') return 'cancelled';
    throw new Error('Could not open the share sheet. Try again, download the original, or use another browser.');
  }
}
