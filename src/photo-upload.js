import { savePhotos } from './db.js';
import { validLocation } from './model.js';

export async function savePhotoSelection(selection, locate) {
  const files = Array.from(selection || []);
  if (!files.length) return null;
  // Validate the entire selection before requesting GPS or writing any original.
  for (const file of files) {
    if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)) throw new Error('Choose only JPEG, PNG, WebP, GIF, or AVIF photos. No photos were saved.');
    if (!file.size || file.size > 40 * 1024 * 1024) throw new Error('Each photo must be nonempty and smaller than 40 MB. No photos were saved.');
  }
  const location = await locate();
  if (!validLocation(location)) throw new Error('Could not get your location. No photos were saved.');
  const photos = files.map(file => ({ id: crypto.randomUUID(), blob: file, name: file.name, type: file.type }));
  const memory = { id: crypto.randomUUID(), date: new Date().toISOString(), location, photoIds: photos.map(photo => photo.id) };
  await savePhotos(memory, photos);
  return { memory, photos };
}
