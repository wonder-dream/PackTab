import type { AssetRef } from '../schema/types';
import { getAssetBlob } from './assetStore';

function canCreateObjectUrl(): boolean {
  return typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
}

function canRevokeObjectUrl(): boolean {
  return typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function';
}

/**
 * Resolves {@link AssetRef}s to usable URLs and owns the lifetime of the
 * generated ObjectURLs for IndexedDB-backed assets.
 */
export class AssetUrlPool {
  private readonly objectUrls = new Map<string, string>();
  private readonly pending = new Map<string, { token: symbol; promise: Promise<string> }>();

  async resolve(ref: AssetRef): Promise<string> {
    if (ref.type === 'builtin') return ref.path;
    if (ref.type === 'url') return ref.url;

    const key = ref.key;
    const cached = this.objectUrls.get(key);
    if (cached !== undefined) return cached;

    const inFlight = this.pending.get(key);
    if (inFlight) return inFlight.promise;

    const token = Symbol();
    const promise = this.loadFromIdb(key, token);
    this.pending.set(key, { token, promise });
    try {
      return await promise;
    } finally {
      if (this.pending.get(key)?.token === token) this.pending.delete(key);
    }
  }

  resolveSync(ref: AssetRef): string {
    if (ref.type === 'builtin') return ref.path;
    if (ref.type === 'url') return ref.url;
    return this.objectUrls.get(ref.key) ?? '';
  }

  release(key: string): void {
    this.pending.delete(key);
    const url = this.objectUrls.get(key);
    this.objectUrls.delete(key);
    if (url && canRevokeObjectUrl()) URL.revokeObjectURL(url);
  }

  releaseAll(): void {
    for (const url of this.objectUrls.values()) {
      if (url && canRevokeObjectUrl()) URL.revokeObjectURL(url);
    }
    this.objectUrls.clear();
    this.pending.clear();
  }

  getActiveObjectUrlCount(): number {
    return this.objectUrls.size;
  }

  private async loadFromIdb(key: string, token: symbol): Promise<string> {
    const blob = await getAssetBlob(key);
    if (!blob || this.pending.get(key)?.token !== token) return '';

    const cached = this.objectUrls.get(key);
    if (cached !== undefined) return cached;

    if (!canCreateObjectUrl()) return '';
    const url = URL.createObjectURL(blob);
    this.objectUrls.set(key, url);
    return url;
  }
}
