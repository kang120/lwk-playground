import { savePhotos } from './db.js';
import { validLocation } from './model.js';
import { mediaInfo } from './media.js';

export async function savePhotoSelection(selection, locate) {
  const files = Array.from(selection || []);
  if (!files.length) return null;
  // Validate the entire selection before requesting GPS or writing any original.
  const formats = files.map(file => {
    const format = mediaInfo(file);
    if (!format) throw new Error('Choose photos or MP4, MOV, WebM, or M4V videos. Nothing was saved.');
    if (!file.size || file.size > format.maxBytes) throw new Error(`${format.kind === 'video' ? 'Videos must be 250 MB or smaller' : 'Photos must be 40 MB or smaller'} and cannot be empty. Nothing was saved.`);
    return format;
  });
  const location = await locate();
  if (!validLocation(location)) throw new Error('Could not get your location. Nothing was saved.');
  const photos = files.map((file, index) => ({ id: crypto.randomUUID(), blob: file, name: file.name, type: formats[index].type }));
  const memory = { id: crypto.randomUUID(), date: new Date().toISOString(), location, photoIds: photos.map(photo => photo.id) };
  await savePhotos(memory, photos);
  return { memory, photos };
}
