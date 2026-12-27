/** Photo pixels live in IndexedDB; trip saves contain stable photo IDs only. */
const DATABASE = 'seoul-life-photos';
const STORE = 'photos';
let database: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (!database) database = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('Photo storage unavailable')); return; }
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error ?? new Error('Photo storage unavailable'));
    request.onblocked = () => reject(new Error('Photo storage blocked'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); database = undefined; };
      resolve(db);
    };
  }).catch(error => { database = undefined; throw error; });
  return database;
}

export async function savePhoto(id: string, blob: Blob): Promise<void> {
  if (!id || !blob.size || !blob.type.startsWith('image/')) throw new Error('Invalid photo');
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    transaction.objectStore(STORE).put(blob, id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Photo could not be saved'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Photo save interrupted'));
  });
}

export async function loadPhoto(id: string): Promise<Blob | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readonly');
    const request = transaction.objectStore(STORE).get(id);
    request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : undefined);
    request.onerror = () => reject(request.error ?? new Error('Photo could not be opened'));
  });
}

export async function deletePhotos(ids: readonly string[]): Promise<void> {
  if (!ids.length) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    ids.forEach(id => transaction.objectStore(STORE).delete(id));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Photo could not be removed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Photo removal interrupted'));
  });
}
