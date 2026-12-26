// Browser offline subsystem using IndexedDB + Cache Storage + StorageManager quota API.
// Explicitly tracks licensing metadata, expiry windows, and storage limits.

const DB_NAME = 'palplay-offline-db';
const DB_VERSION = 1;
const STORE_NAME = 'packages';

export interface OfflinePackageRecord {
  id: string;
  contentType: 'movie' | 'tv';
  movieId: number | null;
  showId: number | null;
  episodeId: number | null;
  title: string;
  quality: string;
  estimatedSizeMb: number;
  storedBytes: number;
  progressPercent: number;
  status: 'queued' | 'downloading' | 'paused' | 'completed' | 'failed' | 'expired';
  licenseExpiresAt: string;
  savedAt: string;
  overview: string;
  posterUrl: string | null;
}

export interface StorageEstimateInfo {
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  supported: boolean;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return { usageBytes: 0, quotaBytes: 0, percentUsed: 0, supported: false };
  }
  try {
    const est = await navigator.storage.estimate();
    const usageBytes = est.usage ?? 0;
    const quotaBytes = est.quota ?? 0;
    const percentUsed = quotaBytes > 0 ? Math.min(100, Math.round((usageBytes / quotaBytes) * 1000) / 10) : 0;
    return { usageBytes, quotaBytes, percentUsed, supported: true };
  } catch {
    return { usageBytes: 0, quotaBytes: 0, percentUsed: 0, supported: false };
  }
}

export async function listOfflinePackages(): Promise<OfflinePackageRecord[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflinePackageRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function putOfflinePackage(pkg: OfflinePackageRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(pkg);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });

  // Also cache artwork if available in Cache Storage for offline browsing
  if (pkg.posterUrl && typeof caches !== 'undefined') {
    try {
      const cache = await caches.open('palplay-offline-artwork');
      await cache.add(pkg.posterUrl);
    } catch {
      // Non-fatal if artwork caching is blocked
    }
  }
}

export async function removeOfflinePackage(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i >= 2 ? 1 : 0)} ${units[i]}`;
}
