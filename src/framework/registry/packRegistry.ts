import type { PackManifest, ThemeItem } from '../schema/types';
import { validatePackManifest } from '../schema/validator';
import { deleteAssetsByPrefix } from '../assets/assetStore';
import { deleteCustomPack, listCustomPacks, saveCustomPack, savePackIfUnchanged } from './packStore';

export class PackRegistry {
  private builtinPacks: PackManifest[] = [];
  private readonly customPacks = new Map<string, PackManifest>();
  private writeQueue: Promise<void> = Promise.resolve();
  private listeners = new Set<() => void>();
  private initPromise: Promise<void> | null = null;

  registerBuiltinPacks(packs: PackManifest[]): void {
    this.builtinPacks = packs.map((pack) => {
      const { valid, manifest, errors } = validatePackManifest(pack);
      if (!valid || !manifest) throw new Error(`Invalid builtin pack: ${errors.join('; ')}`);
      if (manifest.source !== 'builtin') throw new Error(`Expected builtin source for ${manifest.id}`);
      return manifest;
    });
    for (const pack of this.builtinPacks) this.customPacks.delete(pack.id);
    this.emit();
  }

  /** Load custom packs from the pack store. Safe to call multiple times. */
  init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.enqueue(() => this.loadCustomPacks()).catch((error) => {
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  /** Reload custom packs from the pack store, e.g. after another page changed them. */
  reloadCustomPacks(): Promise<void> {
    return this.enqueue(() => this.loadCustomPacks());
  }

  getAllPacks(): PackManifest[] {
    // Match IndexedDB's string key order before and after a reload.
    const custom = [...this.customPacks.values()].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    );
    return [...this.builtinPacks, ...custom];
  }

  getPackById(id: string): PackManifest | undefined {
    return this.builtinPacks.find((pack) => pack.id === id) ?? this.customPacks.get(id);
  }

  getDefaultPack(): PackManifest | undefined {
    return this.getAllPacks()[0];
  }

  getTheme(packId: string, themeId: string): ThemeItem | undefined {
    return this.getPackById(packId)?.themes?.find((theme) => theme.id === themeId);
  }

  getDefaultTheme(packId: string): ThemeItem | undefined {
    const pack = this.getPackById(packId);
    if (!pack) {
      return undefined;
    }

    const themes = pack.themes ?? [];
    if (pack.defaultThemeId) {
      const preferred = themes.find((theme) => theme.id === pack.defaultThemeId);
      if (preferred) {
        return preferred;
      }
    }
    return themes[0];
  }

  getThemeByFeedKey(packId: string, feedKey: string): ThemeItem | undefined {
    const normalizedKey = String(feedKey || '').toLowerCase();
    if (!normalizedKey) return undefined;
    return this.getPackById(packId)?.themes?.find(
      (theme) => String(theme.feedKey || '').toLowerCase() === normalizedKey
    );
  }

  async upsertCustomPack(
    raw: unknown,
    expected?: PackManifest | null
  ): Promise<{ ok: boolean; errors?: string[]; manifest?: PackManifest }> {
    const validation = validatePackManifest(raw);
    if (!validation.valid || !validation.manifest) {
      return { ok: false, errors: validation.errors ?? ['Invalid pack manifest'] };
    }

    const manifest = validation.manifest;
    return this.enqueue(async () => {
      const reserved = () => ({
        ok: false,
        errors: [`Pack id "${manifest.id}" is reserved by a builtin pack`],
      });
      if (this.isBuiltinId(manifest.id)) return reserved();
      if (expected === undefined) {
        await saveCustomPack(manifest);
      } else if (!await savePackIfUnchanged(manifest, expected)) {
        return { ok: false, errors: ['Pack already exists or was changed or removed elsewhere'] };
      }
      // Synchronous builtin registration can run while the save is pending.
      if (this.isBuiltinId(manifest.id)) return reserved();
      this.customPacks.set(manifest.id, manifest);
      this.emit();
      return { ok: true, manifest };
    });
  }

  async removeCustomPack(id: string): Promise<{ ok: boolean; reason?: string }> {
    return this.enqueue(async () => {
      if (this.isBuiltinId(id)) {
        return { ok: false, reason: `Builtin pack "${id}" cannot be removed` };
      }
      if (!this.customPacks.has(id)) {
        return { ok: false, reason: `Custom pack "${id}" not found` };
      }
      await deleteCustomPack(id);
      this.customPacks.delete(id);
      this.emit();
      try {
        await deleteAssetsByPrefix(`pack:${id}:`);
      } catch (error) {
        console.warn('[packRegistry] asset cleanup failed', id, error);
      }
      return { ok: true };
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.writeQueue.then(operation);
    // Report failure to the caller without blocking subsequent writes.
    this.writeQueue = result.then(() => undefined, () => undefined);
    return result;
  }

  private async loadCustomPacks(): Promise<void> {
    const stored = await listCustomPacks();
    this.customPacks.clear();
    for (const pack of stored) {
      if (!this.isBuiltinId(pack.id)) this.customPacks.set(pack.id, pack);
    }
    this.emit();
  }

  private isBuiltinId(id: string): boolean {
    return this.builtinPacks.some((pack) => pack.id === id);
  }

  private emit(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch (error) {
        console.error('[packRegistry] listener failed', error);
      }
    }
  }
}
