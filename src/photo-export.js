// Prepare the original before a tap: iOS requires share() to run during user activation.
export function originalPhotoFile(photo) {
  if (!(photo?.blob instanceof Blob) || !photo.blob.size) throw new Error('This photo is unavailable on this device.');
  const type = photo.type || photo.blob.type;
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' }[type];
  if (!extension) throw new Error('This photo format cannot be shared.');
  let name = (photo.name || `Trip-photo.${extension}`).replaceAll(/[\\/\u0000-\u001f\u007f]/g, '_');
  if (!/\.(jpe?g|png|webp|gif|avif)$/i.test(name)) name += `.${extension}`;
  return new File([photo.blob], name, { type, lastModified: photo.blob.lastModified || Date.now() });
}

export function canSharePhoto(file, device = globalThis.navigator) {
  try { return !!file && typeof device?.share === 'function' && typeof device?.canShare === 'function' && device.canShare({ files: [file] }); }
  catch { return false; }
}

export function isAppleTouchDevice(device = globalThis.navigator) {
  return /iPhone|iPad|iPod/.test(device?.userAgent || '') || (device?.platform === 'MacIntel' && device?.maxTouchPoints > 1);
}

export async function shareOriginalPhoto(file, device = globalThis.navigator) {
  if (!canSharePhoto(file, device)) throw new Error('Sharing is unavailable here. Download the original, or touch and hold the photo to save it.');
  try {
    // No URL, location, or text: share only the original image, keeping image actions available.
    await device.share({ files: [file] });
    // The browser cannot tell whether the user chose Photos or another destination.
    return 'shared';
  } catch (error) {
    if (error.name === 'AbortError') return 'cancelled';
    throw new Error('Could not open the share sheet. Try again, download the original, or touch and hold the photo to save it.');
  }
}
