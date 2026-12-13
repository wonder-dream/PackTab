import { createDatabase, transactionDone } from '../indexedDb';

const STORE_NAME = 'blobs';
const database = createDatabase('ext-pack-assets', STORE_NAME);
const memoryStore = new Map<string, Blob>();

function canUseIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function assertKey(key: string): void {
  if (typeof key !== 'string' || key.trim().length === 0) {
    throw new Error('Asset key must be a non-empty string');
  }
}

export async function putAssetBlob(key: string, blob: Blob): Promise<void> {
  assertKey(key);
  if (!canUseIndexedDb()) {
    memoryStore.set(key, blob);
    return;
  }
  const db = await database.open();
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  transaction.objectStore(STORE_NAME).put(blob, key);
  await transactionDone(transaction);
}

export async function getAssetBlob(key: string, strict = false): Promise<Blob | null> {
  assertKey(key);
  if (!canUseIndexedDb()) return memoryStore.get(key) ?? null;
  try {
    const db = await database.open();
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(key);
    await transactionDone(transaction);
    return request.result instanceof Blob ? request.result : null;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

export async function deleteAssetBlob(key: string): Promise<void> {
  assertKey(key);
  memoryStore.delete(key);
  if (!canUseIndexedDb()) return;
  const db = await database.open();
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  transaction.objectStore(STORE_NAME).delete(key);
  await transactionDone(transaction);
}

async function visitAssets(
  mode: IDBTransactionMode,
  visit: (cursor: IDBCursorWithValue) => void
): Promise<void> {
  const db = await database.open();
  const transaction = db.transaction(STORE_NAME, mode);
  const request = transaction.objectStore(STORE_NAME).openCursor();
  const iteration = new Promise<void>((resolve, reject) => {
    request.onerror = () => reject(request.error ?? new Error('Asset cursor failed'));
    request.onsuccess = () => {
      try {
        const cursor = request.result;
        if (!cursor) return resolve();
        visit(cursor);
        cursor.continue();
      } catch (error) {
        reject(error);
        try {
          transaction.abort();
        } catch {
          // The transaction may already have aborted. Preserve the cursor error.
        }
      }
    };
  });
  await Promise.all([iteration, transactionDone(transaction)]);
}

export async function deleteAssetsByPrefix(prefix: string): Promise<void> {
  if (typeof prefix !== 'string' || prefix.length === 0) {
    throw new Error('Asset key prefix must be a non-empty string');
  }
  for (const key of memoryStore.keys()) {
    if (key.startsWith(prefix)) memoryStore.delete(key);
  }
  if (!canUseIndexedDb()) return;
  await visitAssets('readwrite', (cursor) => {
    if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) cursor.delete();
  });
}

export async function getStorageUsageBytes(): Promise<number> {
  let total = 0;
  for (const blob of memoryStore.values()) total += blob.size;
  if (!canUseIndexedDb()) return total;
  try {
    await visitAssets('readonly', (cursor) => {
      const value: unknown = cursor.value;
      if (value instanceof Blob) total += value.size;
    });
  } catch {
    // Storage usage is best-effort.
  }
  return total;
}

export function resetMemoryAssetStoreForTest(): void {
  memoryStore.clear();
  database.close();
}
