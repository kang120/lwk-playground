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
