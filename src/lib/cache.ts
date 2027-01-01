import type { BuildPhaseItem, WeddingConfig, WeddingIndex } from '../types';

const DB_NAME = 'keepsake_wedding_cache_v1';
const DB_VERSION = 1;
const STORE_CACHE = 'kv';

const KEY_FOLDER_ID = 'keepsake_active_folder_id';
const KEY_ADMIN_OVERRIDE = 'keepsake_admin_config_override';
const KEY_BUILD_PHASES = 'keepsake_build_phases';
const KEY_SELECTED_PERSON = 'keepsake_selected_person_id';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      tx.objectStore(STORE_CACHE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op in restricted/private browsing contexts
  }
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDB();
    const result = await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      tx.objectStore(STORE_CACHE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function saveCachedIndex(folderId: string, index: WeddingIndex): Promise<void> {
  await idbSet(`index:${folderId}`, { data: index, savedAt: new Date().toISOString() });
}

export async function loadCachedIndex(folderId: string): Promise<{ data: WeddingIndex; savedAt: string } | null> {
  return idbGet<{ data: WeddingIndex; savedAt: string }>(`index:${folderId}`);
}

export async function saveCachedConfig(folderId: string, config: WeddingConfig): Promise<void> {
  await idbSet(`config:${folderId}`, { data: config, savedAt: new Date().toISOString() });
}

export async function loadCachedConfig(folderId: string): Promise<{ data: WeddingConfig; savedAt: string } | null> {
  return idbGet<{ data: WeddingConfig; savedAt: string }>(`config:${folderId}`);
}

export async function saveCachedPeopleBin(folderId: string, buffer: ArrayBuffer): Promise<void> {
  await idbSet(`people:${folderId}`, { data: buffer, savedAt: new Date().toISOString() });
}

export async function loadCachedPeopleBin(folderId: string): Promise<{ data: ArrayBuffer; savedAt: string } | null> {
  return idbGet<{ data: ArrayBuffer; savedAt: string }>(`people:${folderId}`);
}

export async function saveCachedFacesJson<T>(folderId: string, data: T): Promise<void> {
  await idbSet(`facesJson:${folderId}`, { data, savedAt: new Date().toISOString() });
}

export async function loadCachedFacesJson<T>(folderId: string): Promise<{ data: T; savedAt: string } | null> {
  return idbGet<{ data: T; savedAt: string }>(`facesJson:${folderId}`);
}

export async function clearAllOfflineCache(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      tx.objectStore(STORE_CACHE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function saveCachedPhotoDescriptors(
  key: string,
  descriptors: Float32Array[]
): Promise<void> {
  await idbSet(`faces:${key}`, descriptors.map((d) => Array.from(d)));
}

export async function getCachedPhotoDescriptors(
  key: string
): Promise<Float32Array[] | null> {
  const raw = await idbGet<number[][]>(`faces:${key}`);
  if (!raw) return null;
  return raw.map((arr) => new Float32Array(arr));
}

export async function savePhotoFaceEntries<T>(key: string, entries: T[]): Promise<void> {
  await idbSet(`faceEntries:${key}`, entries);
}

export async function loadPhotoFaceEntries<T>(key: string): Promise<T[] | null> {
  return idbGet<T[]>(`faceEntries:${key}`);
}

export async function saveFaceClusters<T>(folderId: string, clusters: T[]): Promise<void> {
  await idbSet(`clusters:${folderId}`, { data: clusters, savedAt: new Date().toISOString() });
}

export async function loadFaceClusters<T>(
  folderId: string
): Promise<{ data: T[]; savedAt: string } | null> {
  return idbGet<{ data: T[]; savedAt: string }>(`clusters:${folderId}`);
}

export async function estimateCacheBytes(): Promise<number> {
  try {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      const est = await navigator.storage.estimate();
      return est.usage ?? 0;
    }
  } catch {
    // ignore
  }
  return 0;
}

export async function deleteFolderCache(folderId: string): Promise<void> {
  await Promise.all([
    idbDelete(`index:${folderId}`),
    idbDelete(`config:${folderId}`),
    idbDelete(`people:${folderId}`),
  ]);
}

// Non-sensitive local preferences (never stores OAuth access tokens)
export function getSavedFolderId(): string | null {
  try {
    return localStorage.getItem(KEY_FOLDER_ID);
  } catch {
    return null;
  }
}

export function setSavedFolderId(folderId: string): void {
  try {
    if (folderId.trim()) {
      localStorage.setItem(KEY_FOLDER_ID, folderId.trim());
    } else {
      localStorage.removeItem(KEY_FOLDER_ID);
    }
  } catch {
    // ignore
  }
}

export function getAdminConfigOverride(): Partial<WeddingConfig> | null {
  try {
    const raw = localStorage.getItem(KEY_ADMIN_OVERRIDE);
    return raw ? (JSON.parse(raw) as Partial<WeddingConfig>) : null;
  } catch {
    return null;
  }
}

export function setAdminConfigOverride(config: Partial<WeddingConfig> | null): void {
  try {
    if (config) {
      localStorage.setItem(KEY_ADMIN_OVERRIDE, JSON.stringify(config));
    } else {
      localStorage.removeItem(KEY_ADMIN_OVERRIDE);
    }
  } catch {
    // ignore
  }
}

export function getSavedBuildPhases(): BuildPhaseItem[] | null {
  try {
    const raw = localStorage.getItem(KEY_BUILD_PHASES);
    return raw ? (JSON.parse(raw) as BuildPhaseItem[]) : null;
  } catch {
    return null;
  }
}

export function setSavedBuildPhases(phases: BuildPhaseItem[]): void {
  try {
    localStorage.setItem(KEY_BUILD_PHASES, JSON.stringify(phases));
  } catch {
    // ignore
  }
}

export function getSavedPersonId(): string | null {
  try {
    return localStorage.getItem(KEY_SELECTED_PERSON);
  } catch {
    return null;
  }
}

export function setSavedPersonId(personId: string | null): void {
  try {
    if (personId) {
      localStorage.setItem(KEY_SELECTED_PERSON, personId);
    } else {
      localStorage.removeItem(KEY_SELECTED_PERSON);
    }
  } catch {
    // ignore
  }
}
