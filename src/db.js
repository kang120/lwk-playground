import { mergeSession, pointIdentity } from './import-locations.js';
﻿let database;
const stores = ['memories', 'photos', 'sessions', 'trackerPoints', 'importedPoints'];
export async function openDB() {
  if (database) return database;
  database = await new Promise((resolve, reject) => {
    const request = indexedDB.open('northbound-journal', 3);
    request.onupgradeneeded = () => stores.forEach(name => {
      if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name, { keyPath: 'id' });
    });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Device storage is unavailable. Please use a normal browser window.'));
    request.onblocked = () => reject(new Error('Close other Iceland Map tabs and reload.'));
  });
  database.onversionchange = () => { database.close(); database = null; };
  return database;
}
export async function getAll(name) {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const request = database.transaction(name).objectStore(name).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Could not read your saved data.'));
  });
}
export async function getPhoto(id) {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const request = database.transaction('photos').objectStore('photos').get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Could not open this photo.'));
  });
}
async function write(names, action) {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(names, 'readwrite');
    transaction.oncomplete = resolve;
    transaction.onerror = transaction.onabort = () => reject(new Error(
      transaction.error?.name === 'QuotaExceededError'
        ? 'Your device storage is full. This could not be saved.'
        : 'Could not save to this device. Please try again.'
    ));
    try { action(name => transaction.objectStore(name)); }
    catch (error) { transaction.abort(); reject(error); }
  });
}
export const saveSession = session => write(['sessions'], store => store('sessions').put(session));
export const savePhotos = (memory, photos) => write(['memories', 'photos'], store => {
  photos.forEach(photo => store('photos').put(photo));
  store('memories').put(memory);
});
export const savePhoto = (memory, photo) => savePhotos(memory, [photo]);

export const saveTrackerPoints = points => write(['trackerPoints'], store => { points.forEach(point => store('trackerPoints').put(point)); });

export async function getBackupData() {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(['memories', 'photos', 'sessions', 'importedPoints', 'trackerPoints']);
    const result = {};
    for (const name of ['memories', 'photos', 'sessions', 'importedPoints', 'trackerPoints']) {
      const request = transaction.objectStore(name).getAll();
      request.onsuccess = () => { result[name] = request.result; };
    }
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = transaction.onabort = () => reject(new Error('Could not read your saved photos for backup.'));
  });
}
const pinPosition = memory => JSON.stringify([memory.date, memory.location?.lat, memory.location?.lng, memory.location?.accuracy ?? null]);
export async function restoreTripBackup(backup, hashPhoto) {
  const existing = await getBackupData();
  const oldPhotos = new Map(existing.photos.map(photo => [photo.id, photo]));
  const oldMemories = new Map(existing.memories.map(memory => [memory.id, memory]));
  for (const photo of backup.photos) {
    const saved = oldPhotos.get(photo.id);
    if (saved && (!saved.blob || (saved.type || saved.blob.type) !== photo.type || await hashPhoto(saved.blob) !== photo.sha256)) {
      throw new Error('This backup conflicts with a photo already on this device. Nothing was replaced.');
    }
  }
  for (const memory of backup.memories) {
    const saved = oldMemories.get(memory.id);
    if (saved && pinPosition(saved) !== pinPosition(memory)) throw new Error('This backup conflicts with an existing photo pin. Nothing was replaced.');
  }
  const backendById = new Map(existing.trackerPoints.map(point => [point.id, point]));
  const knownIdentities = new Set([...existing.trackerPoints, ...existing.importedPoints].map(pointIdentity));
  const importedById = new Map(existing.importedPoints.map(point => [point.id, point]));
  const newPoints = [];
  for (const point of backup.trackerPoints || []) {
    const saved = backendById.get(point.id) || importedById.get(point.id);
    if (saved && pointIdentity(saved) !== pointIdentity(point)) throw new Error('A location ID conflicts with existing data. Nothing was replaced.');
    const key = pointIdentity(point);
    if (knownIdentities.has(key)) continue;
    knownIdentities.add(key); newPoints.push(point);
  }
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(['memories', 'photos', 'sessions', 'importedPoints'], 'readwrite');
    const addedMemories = [], addedPoints = [], changedSessions = []; let addedPhotos = 0, addedSessionPoints = 0, failure;
    const abort = error => { failure = error; transaction.abort(); };
    transaction.oncomplete = () => resolve({ addedMemories, addedPhotos, skippedPhotos: backup.photos.length - addedPhotos,
      addedPoints, changedSessions, addedLocations: addedPoints.length + addedSessionPoints });
    transaction.onerror = transaction.onabort = () => reject(failure || new Error(
      transaction.error?.name === 'QuotaExceededError'
        ? 'Your device storage is full. Nothing was imported.'
        : 'The import could not be saved. Nothing was imported.'
    ));
    const pointStore = transaction.objectStore('importedPoints');
    for (const point of newPoints) {
      const request = pointStore.get(point.id);
      request.onsuccess = () => {
        try {
          if (request.result) {
            if (pointIdentity(request.result) !== pointIdentity(point)) abort(new Error('A location ID conflicts with existing data. Nothing was replaced.'));
          } else { pointStore.add(point); addedPoints.push(point); }
        } catch (error) { abort(error); }
      };
    }
    const sessionStore = transaction.objectStore('sessions');
    for (const session of backup.sessions || []) {
      const request = sessionStore.get(session.id);
      request.onsuccess = () => {
        try {
          const saved = request.result, merged = mergeSession(saved, session);
          const count = merged.points.length - (saved?.points.length || 0);
          if (count > 0) { sessionStore.put(merged); changedSessions.push(merged); addedSessionPoints += count; }
        } catch (error) { abort(error); }
      };
    }
    // One atomic transaction: all new photos, pins and imported locations commit together.
    for (const [name, records, old] of [['photos', backup.photos, oldPhotos], ['memories', backup.memories, oldMemories]]) {
      const store = transaction.objectStore(name);
      for (const record of records) {
        const request = store.get(record.id);
        request.onsuccess = () => {
          try {
            const saved = request.result;
            if (saved) {
              if (!old.has(record.id) || (name === 'memories' ? pinPosition(saved) !== pinPosition(record)
                : saved.blob?.size !== old.get(record.id).blob?.size || saved.type !== old.get(record.id).type || saved.name !== old.get(record.id).name)) {
                abort(new Error('Saved photos changed in another tab. Please try importing again.')); return;
              }
              if (name === 'memories') {
                const photoIds = [...new Set([...saved.photoIds, ...record.photoIds])];
                if (photoIds.length > saved.photoIds.length) {
                  const merged = { ...saved, photoIds }; store.put(merged); addedMemories.push(merged);
                }
              }
              return;
            }
            store.add(record);
            if (name === 'photos') addedPhotos++; else addedMemories.push(record);
          } catch (error) { abort(error.name === 'QuotaExceededError' ? new Error('Your device storage is full. Nothing was imported.') : error); }
        };
      }
    }
  });
}

export async function deletePhotoFromPin(memoryId, photoId) {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(['memories', 'photos'], 'readwrite');
    let memories = [], failure;
    transaction.oncomplete = () => resolve(memories);
    transaction.onerror = transaction.onabort = () => reject(failure || new Error('Could not delete this photo. Nothing was changed.'));
    const store = transaction.objectStore('memories');
    const request = store.getAll();
    request.onsuccess = () => {
      try {
        memories = request.result;
        const memory = memories.find(item => item.id === memoryId);
        if (!memory?.photoIds?.includes(photoId)) return;
        const remaining = memory.photoIds.filter(id => id !== photoId);
        if (remaining.length) {
          const updated = { ...memory, photoIds: remaining };
          store.put(updated);
          memories = memories.map(item => item.id === memoryId ? updated : item);
        } else {
          store.delete(memoryId);
          memories = memories.filter(item => item.id !== memoryId);
        }
        // A shared original stays available to any other pins that still reference it.
        if (!memories.some(item => item.photoIds?.includes(photoId))) transaction.objectStore('photos').delete(photoId);
      } catch (error) { failure = new Error('Could not delete this photo. Nothing was changed.'); transaction.abort(); }
    };
  });
}
