export const MAX_PHOTO_BYTES = 40 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 250 * 1024 * 1024;
const image = extension => ({ kind: 'image', extension, maxBytes: MAX_PHOTO_BYTES });
const video = extension => ({ kind: 'video', extension, maxBytes: MAX_VIDEO_BYTES });
export const MEDIA_FORMATS = {
  'image/jpeg': image('jpg'), 'image/png': image('png'), 'image/webp': image('webp'),
  'image/gif': image('gif'), 'image/avif': image('avif'),
  'video/mp4': video('mp4'), 'video/quicktime': video('mov'), 'video/webm': video('webm'), 'video/x-m4v': video('m4v'),
};
const byExtension = { jpeg: 'image/jpeg', ...Object.fromEntries(Object.entries(MEDIA_FORMATS).map(([type, format]) => [format.extension, type])) };
export const MEDIA_ACCEPT = [...Object.keys(MEDIA_FORMATS), '.mp4', '.mov', '.webm', '.m4v'].join(',');
export function mediaInfo(file) {
  const declared = file?.type || file?.blob?.type || '';
  if (typeof declared !== 'string') return null;
  let type = declared.toLowerCase().split(';')[0].trim();
  // Files picked from iPhone Files can lack a MIME type. Don't override an explicit unsupported type.
  if (!type || type === 'application/octet-stream') type = byExtension[file?.name?.split('.').at(-1)?.toLowerCase()];
  return Object.hasOwn(MEDIA_FORMATS, type) ? { type, ...MEDIA_FORMATS[type] } : null;
}
export const validMediaArchivePath = path => /^(photos\/photo-\d{6}\.(jpg|png|webp|gif|avif)|videos\/video-\d{6}\.(mp4|mov|webm|m4v))$/.test(path);
