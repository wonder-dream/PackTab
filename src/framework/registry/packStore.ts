import { createDatabase, transactionDone } from '../indexedDb';
import type { PackManifest } from '../schema/types';

const STORE_NAME = 'packs';
const database = createDatabase('ext-packs', STORE_NAME, { keyPath: 'id' });
const memoryStore = new Map<string, PackManifest>();

function supportsIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

async function runRequest<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await database.open();
  const transaction = db.transaction(STORE_NAME, mode);
  const request = operation(transaction.objectStore(STORE_NAME));
  await transactionDone(transaction);
  return request.result;
}

export async function listCustomPacks(): Promise<PackManifest[]> {
  if (!supportsIndexedDb()) return [...memoryStore.values()];
  return runRequest('readonly', (store) => store.getAll());
}

export async function getCustomPack(id: string): Promise<PackManifest | null> {
  if (!supportsIndexedDb()) return memoryStore.get(id) ?? null;
  return (await runRequest('readonly', (store) => store.get(id))) ?? null;
}

export async function saveCustomPack(manifest: PackManifest): Promise<void> {
  if (!supportsIndexedDb()) {
    memoryStore.set(manifest.id, manifest);
    return;
  }
  await runRequest('readwrite', (store) => store.put(manifest));
}

export async function deleteCustomPack(id: string): Promise<void> {
  if (!supportsIndexedDb()) {
    memoryStore.delete(id);
    return;
  }
  await runRequest('readwrite', (store) => store.delete(id));
}

export function resetMemoryPackStoreForTest(): void {
  memoryStore.clear();
  database.close();
}
