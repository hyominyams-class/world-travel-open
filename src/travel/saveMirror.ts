/**
 * IndexedDB copy of the travel save.
 *
 * localStorage stays the synchronous source that `loadTravel` reads. Every save is
 * also written here, and before the app renders `restoreTravelSave` puts this copy
 * back into localStorage when the local save is missing or older (cleared storage,
 * a failed quota write). Both stores belong to the same browser and address.
 */
/** localStorage key of the travel save; `state.ts` re-exports it as TRAVEL_SAVE_KEY. */
export const TRAVEL_SAVE_STORAGE_KEY = 'world-travel-library.v1';
const DB_NAME = 'world-travel-save';
const STORE = 'saves';
const RECORD = 'travel';
const WRITE_DELAY_MS = 400;
const RESTORE_TIMEOUT_MS = 1500;

type MirrorRecord = { json: string; savedAt: number };

let dbPromise: Promise<IDBDatabase | null> | undefined;
let pending: MirrorRecord | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let flushHooked = false;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE); };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); dbPromise = undefined; };
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}

function readRecord(): Promise<MirrorRecord | undefined> {
  return openDb().then(db => new Promise<MirrorRecord | undefined>(resolve => {
    if (!db) { resolve(undefined); return; }
    try {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(RECORD);
      request.onsuccess = () => {
        const value = request.result as Partial<MirrorRecord> | undefined;
        resolve(value && typeof value.json === 'string' && typeof value.savedAt === 'number' ? { json: value.json, savedAt: value.savedAt } : undefined);
      };
      request.onerror = () => resolve(undefined);
    } catch { resolve(undefined); }
  }));
}

function writeRecord(record: MirrorRecord): void {
  void openDb().then(db => {
    if (!db) return;
    try { db.transaction(STORE, 'readwrite').objectStore(STORE).put(record, RECORD); }
    catch { /* localStorage still holds the save. */ }
  });
}

function flush(): void {
  clearTimeout(timer);
  timer = undefined;
  const record = pending;
  pending = undefined;
  if (record) writeRecord(record);
}

function hookFlush(): void {
  if (flushHooked || typeof window === 'undefined') return;
  flushHooked = true;
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}

/** Records a save: stamps the local copy and queues the IndexedDB copy. */
export function mirrorTravelSave(key: string, json: string, storage: Pick<Storage, 'setItem'> | null, localSaved: boolean): void {
  const savedAt = Date.now();
  if (localSaved) {
    try { storage?.setItem(key + '.savedAt', String(savedAt)); }
    catch { /* The IndexedDB copy carries the newer time. */ }
  }
  if (typeof indexedDB === 'undefined') return;
  pending = { json, savedAt };
  hookFlush();
  clearTimeout(timer);
  timer = setTimeout(flush, WRITE_DELAY_MS);
}

/**
 * Copies the IndexedDB save into localStorage when the local one is missing or older.
 * Resolves true when it restored. Never rejects and gives up after a short wait.
 */
export function restoreTravelSave(key: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null): Promise<boolean> {
  if (!storage || typeof indexedDB === 'undefined') return Promise.resolve(false);
  const restore = readRecord().then(record => {
    if (!record) return false;
    try {
      const local = storage.getItem(key);
      const localAt = Number(storage.getItem(key + '.savedAt')) || 0;
      if (local === record.json) return false;
      if (local !== null && record.savedAt <= localAt) return false;
      JSON.parse(record.json);
      storage.setItem(key, record.json);
      storage.setItem(key + '.savedAt', String(record.savedAt));
      return true;
    } catch { return false; }
  });
  const timeout = new Promise<boolean>(resolve => setTimeout(() => resolve(false), RESTORE_TIMEOUT_MS));
  return Promise.race([restore, timeout]);
}
