import type { PackManifest } from '../schema/types';
import { validatePackManifest } from '../schema/validator';
import { deleteAssetBlob, getAssetBlob, putAssetBlob } from '../assets/assetStore';
import { listCustomPacks } from './packStore';

let lastTimestamp = 0;
function defaultPackId(): string {
  lastTimestamp = Math.max(Date.now(), lastTimestamp + 1);
  return `custom-${lastTimestamp}`;
}

function sanitizeId(value?: string): string {
  return (typeof value === 'string' ? value : '').trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '').slice(0, 64) || defaultPackId();
}

export function uniquePackId(base: string, taken: Iterable<string> = []): string {
  const used = new Set(taken);
  const root = sanitizeId(base);
  let id = root;
  for (let i = 2; used.has(id); i++) {
    const suffix = `-${i}`;
    id = root.slice(0, 64 - suffix.length) + suffix;
  }
  return id;
}

function assetRefs(pack: PackManifest) {
  return [pack.assets.logo, pack.assets.title,
    ...pack.themes.flatMap(theme => [theme.avatar, theme.wallpaper]),
    ...(pack.capabilities?.customTools ?? []).map(tool => tool.icon)];
}

export function collectIdbKeys(pack: PackManifest): Set<string> {
  return new Set(assetRefs(pack).flatMap(ref => ref.type === 'idb' ? [ref.key] : []));
}

/** Only use fresh keys: a rejected manifest must never roll back existing assets. */
export async function commitNewAssets<T extends { ok: boolean }>(
  assets: ReadonlyMap<string, Blob>, commit: () => Promise<T>
): Promise<T> {
  const written: string[] = [];
  let committed = false;
  try {
    for (const [key, blob] of assets) {
      await putAssetBlob(key, blob);
      written.push(key);
    }
    const result = await commit();
    committed = result.ok;
    return result;
  } finally {
    if (!committed) {
      await Promise.all(written.map(key => deleteAssetBlob(key).catch(error =>
        console.warn('Asset rollback failed', key, error))));
    }
  }
}

interface CloneOptions {
  newId?: string;
  newName?: string;
  newShortName?: string;
  existingIds?: Iterable<string>;
  /** Defer writes until the caller commits the new manifest. */
  stagedAssets?: Map<string, Blob>;
}

export async function clonePackToCustom(sourcePack: PackManifest, options: CloneOptions = {}): Promise<PackManifest> {
  // Validation rebuilds every nested object, including tools, from schema fields.
  const source = validatePackManifest(sourcePack);
  if (!source.valid || !source.manifest) {
    throw new Error(`Cannot clone an invalid pack manifest: ${source.errors.join('; ')}`);
  }
  const clone = source.manifest;
  const stored = await listCustomPacks();
  clone.id = uniquePackId(options.newId ?? '', [clone.id, ...stored.map(p => p.id), ...(options.existingIds ?? [])]);
  clone.source = 'local';
  clone.name = (options.newName?.trim() || `${clone.name} 副本`).slice(0, 128);
  clone.shortName = (options.newShortName?.trim() || clone.shortName).slice(0, 64);
  delete clone.remoteMeta;

  // One isolated namespace per attempt, even when two pages request the same id.
  const remapped = new Map<string, string>();
  const assets = new Map<string, Blob>();
  for (const ref of assetRefs(clone)) {
    if (ref.type !== 'idb') continue;
    const oldKey = ref.key;
    let key = remapped.get(oldKey);
    if (!key) {
      key = `pack:${clone.id}:${crypto.randomUUID()}`;
      const blob = await getAssetBlob(oldKey, true);
      // Empty drafts contain placeholders with no corresponding blob.
      if (blob) assets.set(key, blob);
      remapped.set(oldKey, key);
    }
    ref.key = key;
  }
  const result = validatePackManifest(clone);
  if (!result.valid || !result.manifest) {
    throw new Error(`Cloned pack failed validation: ${result.errors.join('; ')}`);
  }
  if (options.stagedAssets) {
    for (const [key, blob] of assets) options.stagedAssets.set(key, blob);
  } else {
    await commitNewAssets(assets, async () => ({ ok: true }));
  }
  return result.manifest;
}

/** A minimal valid local pack (one default theme) for the Pack Studio. */
export function createEmptyCustomPackDraft(id?: string): PackManifest {
  const packId = sanitizeId(id);
  const themeId = 'default';
  const draft: PackManifest = {
    schemaVersion: 1,
    id: packId,
    source: 'local',
    name: '新建资源包',
    shortName: '新资源包',
    version: '1.0.0',
    assets: {
      logo: { type: 'idb', key: `pack:${packId}:logo` },
      title: { type: 'idb', key: `pack:${packId}:title` },
    },
    defaultThemeId: themeId,
    themes: [{
      id: themeId,
      displayName: '默认主题',
      color: '#667eea',
      avatar: { type: 'idb', key: `pack:${packId}:theme:${themeId}:avatar` },
      wallpaper: { type: 'idb', key: `pack:${packId}:theme:${themeId}:wallpaper` },
    }],
  };
  const validation = validatePackManifest(draft);
  if (!validation.valid || !validation.manifest) {
    throw new Error(`Empty pack draft failed validation: ${validation.errors.join('; ')}`);
  }
  return validation.manifest;
}
