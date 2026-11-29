const DB_NAME = "bunkbudget-db";
const DB_VERSION = 1;

export const STORE_META = "meta";
export const STORE_SEMESTERS = "semesters";
export const STORE_SUBJECTS = "subjects";
export const STORE_TIMETABLE_SLOTS = "timetable_slots";
export const STORE_ATTENDANCE_LOGS = "attendance_logs";

let cachedDbPromise: Promise<IDBDatabase> | null = null;
let cachedDbInstance: IDBDatabase | null = null;

function ensureIndexedDbAvailable(): IDBFactory {
  if (typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is not available in this environment");
  }
  return indexedDB;
}

export function openDb(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;

  cachedDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let factory: IDBFactory;
    try {
      factory = ensureIndexedDbAvailable();
    } catch (err) {
      cachedDbPromise = null;
      reject(err);
      return;
    }

    const request = factory.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "key" });
      }

      if (!db.objectStoreNames.contains(STORE_SEMESTERS)) {
        db.createObjectStore(STORE_SEMESTERS, {
          keyPath: "id",
          autoIncrement: true,
        });
      }

      if (!db.objectStoreNames.contains(STORE_SUBJECTS)) {
        const subjectStore = db.createObjectStore(STORE_SUBJECTS, {
          keyPath: "id",
          autoIncrement: true,
        });
        subjectStore.createIndex("by_semesterId", "semesterId", {
          unique: false,
        });
      }

      if (!db.objectStoreNames.contains(STORE_TIMETABLE_SLOTS)) {
        const slotStore = db.createObjectStore(STORE_TIMETABLE_SLOTS, {
          keyPath: "id",
          autoIncrement: true,
        });
        slotStore.createIndex("by_semesterId", "semesterId", { unique: false });
        slotStore.createIndex("by_subjectId", "subjectId", { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_ATTENDANCE_LOGS)) {
        const logStore = db.createObjectStore(STORE_ATTENDANCE_LOGS, {
          keyPath: "id",
          autoIncrement: true,
        });
        logStore.createIndex("by_semesterId", "semesterId", { unique: false });
        logStore.createIndex("by_subjectId", "subjectId", { unique: false });
        logStore.createIndex("by_slot_date", ["timetableSlotId", "logDate"], {
          unique: false,
        });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        if (cachedDbInstance === db) {
          cachedDbInstance = null;
          cachedDbPromise = null;
        }
      };
      cachedDbInstance = db;
      resolve(db);
    };

    request.onerror = () => {
      cachedDbPromise = null;
      reject(request.error ?? new Error("Failed to open IndexedDB"));
    };

    request.onblocked = () => {
      cachedDbPromise = null;
      reject(new Error("IndexedDB open was blocked"));
    };
  });

  return cachedDbPromise;
}

export function resetDbConnection(): void {
  if (cachedDbInstance) {
    try {
      cachedDbInstance.close();
    } catch {
      // Ignore close errors
    }
  }
  cachedDbInstance = null;
  cachedDbPromise = null;
}

export function deleteDb(): Promise<void> {
  resetDbConnection();
  return new Promise<void>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      resolve();
      return;
    }
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to delete IndexedDB"));
    req.onblocked = () => resolve();
  });
}

export function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

export function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    tx.onerror = () =>
      reject(tx.error ?? new Error("IndexedDB transaction failed"));
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.persist !== "function"
  ) {
    return false;
  }
  try {
    const already =
      typeof navigator.storage.persisted === "function"
        ? await navigator.storage.persisted()
        : false;
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isStoragePersisted(): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.persisted !== "function"
  ) {
    return false;
  }
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}
