import { Zip, ZipPassThrough, Unzip } from 'fflate';
import { validateBackupLocations } from './import-locations.js';
import { MEDIA_FORMATS, MAX_PHOTO_BYTES, MAX_VIDEO_BYTES, mediaInfo, validMediaArchivePath } from './media.js';
import { validLocation } from './model.js';
import { fetchTrackerPage, trackerSessions } from './tracker.js';

const FORMAT = 'iceland-map-backup';
const MAX_JSON = 64 * 1024 * 1024;
const MAX_BACKUP = 2 * 1024 * 1024 * 1024;
const invalid = () => new Error('This backup is incomplete or invalid. Choose the original ZIP exported by Iceland Map.');
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 200;
const validDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const jsonBlob = value => new Blob([JSON.stringify(value)], { type: 'application/json' });
export async function photoHash(blob) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function cleanMemories(memories, photoIds) {
  if (!Array.isArray(memories) || memories.length > 20000) throw invalid();
  const ids = new Set();
  return memories.map(memory => {
    if (!memory || !validId(memory.id) || ids.has(memory.id) || !validDate(memory.date)
      || !validLocation(memory.location) || !Array.isArray(memory.photoIds) || !memory.photoIds.length
      || new Set(memory.photoIds).size !== memory.photoIds.length || memory.photoIds.some(id => !photoIds.has(id))) throw invalid();
    ids.add(memory.id);
    return { id: memory.id, date: memory.date, location: {
      lat: memory.location.lat, lng: memory.location.lng,
      ...(Number.isFinite(memory.location.accuracy) && memory.location.accuracy >= 0 ? { accuracy: memory.location.accuracy } : {}),
    }, photoIds: [...memory.photoIds] };
  });
}
export function locationGeoJSON(trackerPoints, sessions) {
  return { type: 'FeatureCollection', features: [...sessions, ...trackerSessions(trackerPoints)].filter(session => session.points?.length).map(session => ({
    type: 'Feature', properties: { id: session.id, source: session.source || 'browser', timestamps: session.points.map(point => point.timestamp || null) },
    geometry: session.points.length === 1
      ? { type: 'Point', coordinates: [session.points[0].lng, session.points[0].lat] }
      : { type: 'LineString', coordinates: session.points.map(point => [point.lng, point.lat]) },
  })) };
}
export async function createBackup({ memories, photos, sessions = [], trackerPoints = [] }, onProgress = () => {}) {
  const referenced = new Set(memories.flatMap(memory => memory.photoIds || []));
  const originals = photos.filter(photo => referenced.has(photo.id));
  if (originals.length !== referenced.size || originals.length > 20000) throw new Error('A saved photo or video is missing. The backup was not created.');
  if (originals.reduce((size, photo) => size + (photo.blob?.size || 0), 0) > MAX_BACKUP - MAX_JSON * 3) throw new Error('This backup is too large for one download (2 GB maximum).');
  const metadata = [];
  for (const photo of originals) {
    const format = mediaInfo(photo);
    if (!validId(photo.id) || !(photo.blob instanceof Blob) || !format || !photo.blob.size || photo.blob.size > format.maxBytes) throw new Error('A saved file could not be read. The backup was not created.');
    onProgress(`Preparing file ${metadata.length + 1} of ${originals.length}…`);
    metadata.push({ id: photo.id, name: photo.name || 'Memory', type: format.type, size: photo.blob.size,
      file: `${format.kind === 'video' ? 'videos/video' : 'photos/photo'}-${String(metadata.length + 1).padStart(6, '0')}.${format.extension}`, sha256: await photoHash(photo.blob) });
  }
  const exportedAt = new Date().toISOString();
  const manifest = { format: FORMAT, version: metadata.some(file => file.type.startsWith('video/')) ? 2 : 1, exportedAt, memories: cleanMemories(memories, new Set(metadata.map(photo => photo.id))), photos: metadata };
  const entries = [
    ['iceland-backup.json', jsonBlob(manifest)],
    ['locations.json', jsonBlob({ version: 1, exportedAt, trackerPoints, sessions })],
    ['locations.geojson', jsonBlob(locationGeoJSON(trackerPoints, sessions))],
    ...metadata.map((photo, index) => [photo.file, originals[index].blob]),
  ];
  if (entries.slice(0, 3).some(([, blob]) => blob.size > MAX_JSON)) throw new Error('There are too many locations for one backup.');
  const chunks = [];
  let zipError;
  const zip = new Zip((error, data) => { if (error) zipError = error; else chunks.push(data); });
  for (let index = 0; index < entries.length; index++) {
    onProgress(`Creating backup · ${index + 1} of ${entries.length} files…`);
    const [name, blob] = entries[index];
    const entry = new ZipPassThrough(name);
    zip.add(entry);
    // Read one small chunk at a time instead of loading every original into a single byte array.
    for (let offset = 0; offset < blob.size; offset += 256 * 1024) {
      entry.push(new Uint8Array(await blob.slice(offset, offset + 256 * 1024).arrayBuffer()));
      if (zipError) throw zipError;
    }
    entry.push(new Uint8Array(), true);
  }
  zip.end();
  if (zipError) throw zipError;
  const blob = new Blob(chunks, { type: 'application/zip' });
  if (blob.size > MAX_BACKUP) throw new Error('This backup exceeds the 2 GB download limit.');
  return { blob, name: `Iceland-backup-${exportedAt.slice(0, 19).replaceAll(':', '-')}.zip`, photos: originals.length, locations: trackerPoints.length + sessions.reduce((sum, session) => sum + session.points.length, 0) };
}
export async function readTripBackup(blob, onProgress = () => {}) {
  if (!blob?.size || blob.size > MAX_BACKUP || blob.size < 22) throw invalid();
  // Our backups have no ZIP comment. Require a complete end record before touching device storage.
  const footer = new DataView(await blob.slice(-22).arrayBuffer());
  if (footer.getUint32(0, true) !== 0x06054b50 || footer.getUint16(20, true) !== 0) throw invalid();
  const files = new Map(), pending = new Set();
  let total = 0, failure;
  const unzip = new Unzip(file => {
    if (files.has(file.name) || pending.has(file.name) || files.size + pending.size >= 20003
      || (!/^(iceland-backup\.json|locations\.json|locations\.geojson)$/.test(file.name) && !validMediaArchivePath(file.name))
      || file.compression !== 0) throw invalid();
    pending.add(file.name);
    const chunks = []; let size = 0;
    file.ondata = (error, data, final) => {
      if (error) { failure = invalid(); return; }
      size += data.length; total += data.length;
      const limit = file.name.startsWith('photos/') ? MAX_PHOTO_BYTES : file.name.startsWith('videos/') ? MAX_VIDEO_BYTES : MAX_JSON;
      if (size > limit || total > MAX_BACKUP) throw invalid();
      chunks.push(data.slice());
      if (final) { files.set(file.name, new Blob(chunks)); pending.delete(file.name); }
    };
    file.start();
  });
  try {
    for (let offset = 0; offset < blob.size; offset += 256 * 1024) {
      onProgress(`Reading backup · ${Math.min(100, Math.round((offset + 256 * 1024) / blob.size * 100))}%…`);
      unzip.push(new Uint8Array(await blob.slice(offset, offset + 256 * 1024).arrayBuffer()), offset + 256 * 1024 >= blob.size);
      if (failure) throw failure;
    }
  } catch { throw invalid(); }
  if (pending.size || files.size !== footer.getUint16(10, true) || !files.has('iceland-backup.json') || !files.has('locations.json') || !files.has('locations.geojson')) throw invalid();
  let manifest;
  try { manifest = JSON.parse(await files.get('iceland-backup.json').text()); } catch { throw invalid(); }
  if (manifest?.format !== FORMAT || ![1, 2].includes(manifest.version) || !Array.isArray(manifest.photos) || manifest.photos.length > 20000) throw invalid();
  const photos = [], ids = new Set(), paths = new Set();
  for (const photo of manifest.photos) {
    const format = Object.hasOwn(MEDIA_FORMATS, photo?.type) ? MEDIA_FORMATS[photo.type] : null;
    if (!photo || !validId(photo.id) || ids.has(photo.id) || paths.has(photo.file) || !format
      || (format.kind === 'video' && manifest.version !== 2)
      || !validMediaArchivePath(photo.file) || !photo.file.startsWith(format.kind === 'video' ? 'videos/video-' : 'photos/photo-') || !photo.file.endsWith('.' + format.extension)
      || typeof photo.name !== 'string' || photo.name.length > 1000 || !/^[a-f0-9]{64}$/.test(photo.sha256)) throw invalid();
    const original = files.get(photo.file);
    if (!original?.size || original.size !== photo.size || original.size > format.maxBytes) throw invalid();
    onProgress(`Checking file ${photos.length + 1} of ${manifest.photos.length}…`);
    if (await photoHash(original) !== photo.sha256) throw new Error('A file in this backup is damaged. Nothing was imported.');
    ids.add(photo.id); paths.add(photo.file);
    photos.push({ id: photo.id, name: photo.name, type: photo.type, blob: original.slice(0, original.size, photo.type), sha256: photo.sha256 });
  }
  if (files.size !== paths.size + 3) throw invalid();
  const memories = cleanMemories(manifest.memories, ids);
  const referenced = new Set(memories.flatMap(memory => memory.photoIds));
  if (photos.some(photo => !referenced.has(photo.id))) throw invalid();
  let locations;
  try { locations = validateBackupLocations(JSON.parse(await files.get('locations.json').text())); } catch { throw new Error('The backup contains invalid locations. Nothing was imported.'); }
  return { memories, photos, ...locations };
}

export async function fetchBackupLocations(onProgress = () => {}, fetchPage = fetchTrackerPage) {
  const points = []; let after = 0, page;
  do {
    onProgress(`Loading recorded path ? ${points.length} locations?`);
    page = await fetchPage(after);
    points.push(...page.points); after = page.next;
  } while (page.hasMore);
  return points;
}
