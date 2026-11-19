let database;
const stores = ['memories', 'photos', 'sessions', 'trackerPoints'];
export async function openDB() {
  if (database) return database;
  database = await new Promise((resolve, reject) => {
    const request = indexedDB.open('northbound-journal', 2);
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
export const savePhoto = (memory, photo) => write(['memories', 'photos'], store => {
  store('photos').put(photo);
  store('memories').put(memory);
});

export const saveTrackerPoints = points => write(['trackerPoints'], store => { points.forEach(point => store('trackerPoints').put(point)); });

export async function getBackupData() {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(['memories', 'photos', 'sessions']);
    const result = {};
    for (const name of ['memories', 'photos', 'sessions']) {
      const request = transaction.objectStore(name).getAll();
      request.onsuccess = () => { result[name] = request.result; };
    }
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = transaction.onabort = () => reject(new Error('Could not read your saved photos for backup.'));
  });
}
const pinIdentity = memory => JSON.stringify([memory.date, memory.location?.lat, memory.location?.lng, memory.location?.accuracy ?? null, memory.photoIds]);
export async function restorePhotoBackup(backup, hashPhoto) {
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
    if (saved && pinIdentity(saved) !== pinIdentity(memory)) throw new Error('This backup conflicts with an existing photo pin. Nothing was replaced.');
  }
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(['memories', 'photos'], 'readwrite');
    const addedMemories = []; let addedPhotos = 0, failure;
    const abort = error => { failure = error; transaction.abort(); };
    transaction.oncomplete = () => resolve({ addedMemories, addedPhotos, skippedPhotos: backup.photos.length - addedPhotos });
    transaction.onerror = transaction.onabort = () => reject(failure || new Error(
      transaction.error?.name === 'QuotaExceededError'
        ? 'Your device storage is full. No photos were imported.'
        : 'The import could not be saved. No photos were imported.'
    ));
    // One atomic transaction: either all new pins and originals commit, or none do.
    for (const [name, records, old] of [['photos', backup.photos, oldPhotos], ['memories', backup.memories, oldMemories]]) {
      const store = transaction.objectStore(name);
      for (const record of records) {
        const request = store.get(record.id);
        request.onsuccess = () => {
          try {
            const saved = request.result;
            if (saved) {
              if (!old.has(record.id) || (name === 'memories' ? pinIdentity(saved) !== pinIdentity(record)
                : saved.blob?.size !== old.get(record.id).blob?.size || saved.type !== old.get(record.id).type || saved.name !== old.get(record.id).name)) {
                abort(new Error('Saved photos changed in another tab. Please try importing again.')); return;
              }
              return;
            }
            store.add(record);
            if (name === 'photos') addedPhotos++; else addedMemories.push(record);
          } catch (error) { abort(error.name === 'QuotaExceededError' ? new Error('Your device storage is full. No photos were imported.') : error); }
        };
      }
    }
  });
}
