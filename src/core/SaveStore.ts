import type { TripRecord } from '../shared/contracts';

const DATABASE_NAME = 'seoul-climate-explorer';
const DATABASE_VERSION = 1;
const TRIP_STORE = 'trips';

export interface SaveResult {
  persistent: boolean;
  error?: string;
}

export interface SaveStoreOptions {
  indexedDB?: IDBFactory | null;
  databaseName?: string;
}

function cloneTrip(record: TripRecord): TripRecord {
  return {
    ...record,
    weather: { ...record.weather },
    photo: record.photo,
  };
}

function compareNewestFirst(left: TripRecord, right: TripRecord): number {
  const timeDifference = Date.parse(right.createdAt) - Date.parse(left.createdAt);
  return Number.isFinite(timeDifference) && timeDifference !== 0
    ? timeDifference
    : right.id.localeCompare(left.id);
}

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return '기기 저장 공간이 부족해요.';
  }
  if (error instanceof Error && error.message) {
    return `기기에 저장하지 못했어요: ${error.message}`;
  }
  return '이 기기에 저장하지 못했어요.';
}

function resolveIndexedDB(): IDBFactory | null {
  try {
    return typeof globalThis.indexedDB === 'undefined' ? null : globalThis.indexedDB;
  } catch {
    return null;
  }
}

/**
 * Stores a complete trip, including its Blob, as one IndexedDB value. A tab-local
 * memory copy remains available when browser persistence is absent or fails.
 */
export class SaveStore {
  private readonly factory: IDBFactory | null;
  private readonly databaseName: string;
  private readonly memoryTrips = new Map<string, TripRecord>();
  private databasePromise: Promise<IDBDatabase> | null = null;

  constructor(options: SaveStoreOptions = {}) {
    this.factory = options.indexedDB === undefined ? resolveIndexedDB() : options.indexedDB;
    this.databaseName = options.databaseName ?? DATABASE_NAME;
  }

  async saveTrip(record: TripRecord): Promise<SaveResult> {
    const snapshot = cloneTrip(record);
    this.memoryTrips.set(snapshot.id, snapshot);

    if (!this.factory) {
      return {
        persistent: false,
        error: '이 브라우저에서는 기기 저장을 사용할 수 없어요.',
      };
    }

    try {
      const database = await this.openDatabase();
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(TRIP_STORE, 'readwrite');
        transaction.objectStore(TRIP_STORE).put(snapshot);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('저장 작업이 끝나지 않았어요.'));
        transaction.onabort = () => reject(transaction.error ?? new Error('저장 작업이 취소됐어요.'));
      });
      return { persistent: true };
    } catch (error) {
      this.databasePromise = null;
      return { persistent: false, error: errorMessage(error) };
    }
  }

  async listTrips(): Promise<TripRecord[]> {
    const merged = new Map<string, TripRecord>();

    if (this.factory) {
      try {
        const database = await this.openDatabase();
        const persisted = await new Promise<TripRecord[]>((resolve, reject) => {
          const transaction = database.transaction(TRIP_STORE, 'readonly');
          const request = transaction.objectStore(TRIP_STORE).getAll();
          let records: TripRecord[] = [];
          request.onsuccess = () => { records = request.result as TripRecord[]; };
          request.onerror = () => reject(request.error ?? new Error('수첩을 읽지 못했어요.'));
          transaction.oncomplete = () => resolve(records);
          transaction.onerror = () => reject(transaction.error ?? new Error('수첩을 읽지 못했어요.'));
          transaction.onabort = () => reject(transaction.error ?? new Error('수첩 읽기가 취소됐어요.'));
        });
        for (const record of persisted) merged.set(record.id, cloneTrip(record));
      } catch {
        this.databasePromise = null;
      }
    }

    for (const record of this.memoryTrips.values()) merged.set(record.id, cloneTrip(record));
    return [...merged.values()].sort(compareNewestFirst).map(cloneTrip);
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (!this.factory) {
      return Promise.reject(new Error('기기 저장을 사용할 수 없어요.'));
    }
    if (this.databasePromise) return this.databasePromise;

    this.databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = this.factory!.open(this.databaseName, DATABASE_VERSION);
      } catch (error) {
        reject(error);
        return;
      }

      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(TRIP_STORE)) {
          const store = database.createObjectStore(TRIP_STORE, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt');
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
      request.onerror = () => reject(request.error ?? new Error('기기 저장소를 열지 못했어요.'));
      request.onblocked = () => reject(new Error('다른 화면에서 기기 저장소를 사용하고 있어요.'));
    });

    return this.databasePromise;
  }
}

const defaultStore = new SaveStore();

export function saveTrip(record: TripRecord): Promise<SaveResult> {
  return defaultStore.saveTrip(record);
}

export function listTrips(): Promise<TripRecord[]> {
  return defaultStore.listTrips();
}
