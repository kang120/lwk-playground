// Photo viewing is a UI action, never a map popup/camera operation.
export const PHOTO_MARKER_OPTIONS = { autoPanOnFocus: false };
export function bindPhotoViewer(marker, photos, onOpen) {
  const open = () => onOpen({ photos, opener: marker.getElement() });
  marker.on('click', open);
  return () => marker.off('click', open);
}
export function photosStillOnPins(photos, memories) {
  const pins = new Map(memories.map(memory => [memory.id, new Set(memory.photoIds || [])]));
  return photos.filter(photo => pins.get(photo.memoryId)?.has(photo.photoId));
}
