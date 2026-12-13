import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { UnzipFileInfo } from 'fflate';
import {
  deleteAssetBlob,
  getAssetBlob,
} from '../assets/assetStore';
import type { PackRegistry } from '../registry/packRegistry';
import { collectIdbKeys, commitNewAssets, uniquePackId } from '../registry/packCloning';
import type { AssetRef, PackManifest } from '../schema/types';

/** Hard limit for a pack ZIP file (compressed). */
export const MAX_PACK_ZIP_BYTES = 50 * 1024 * 1024;
/** Hard limit for a single file inside a pack ZIP (uncompressed). */
export const MAX_SINGLE_FILE_BYTES = 10 * 1024 * 1024;
/**
 * Image extensions accepted inside a pack archive. SVG is intentionally
 * excluded because it can carry executable scripts.
 */
export const ALLOWED_IMAGE_EXTS: readonly string[] = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];

const MANIFEST_ENTRY = 'manifest.json';
const MAX_TOTAL_UNCOMPRESSED_BYTES = MAX_PACK_ZIP_BYTES * 2;
const ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const EXT_BY_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

type ArchiveAssetRef = { type: 'archive'; path: string };
type AnyAssetRef = AssetRef | ArchiveAssetRef;

interface AssetSlot {
  get(): AnyAssetRef;
  set(ref: AnyAssetRef): void;
}

export interface ExportPackOptions {
  fetchBuiltinAsset?: (path: string) => Promise<Blob | null>;
  requireBuiltinAssets?: boolean;
}

export interface ImportPackOptions {
  source?: 'local' | 'remote';
  expectedId?: string;
  expectedVersion?: string;
  remoteMeta?: PackManifest['remoteMeta'];
  onIdConflict?: 'rename' | 'overwrite' | 'reject';
}

export interface ImportPackResult {
  ok: boolean;
  manifest?: PackManifest;
  errors?: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Cross-realm-safe Uint8Array check. */
function isUint8Array(value: unknown): value is Uint8Array {
  return (
    value instanceof Uint8Array ||
    (ArrayBuffer.isView(value) && Object.prototype.toString.call(value) === '[object Uint8Array]')
  );
}

function isAllowedImageEntry(entryPath: string): boolean {
  const base = entryPath.slice(entryPath.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  const ext = dot >= 0 ? base.slice(dot).toLowerCase() : '';
  return ALLOWED_IMAGE_EXTS.includes(ext);
}

function mimeForEntry(entryPath: string): string {
  const base = entryPath.slice(entryPath.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  const ext = dot >= 0 ? base.slice(dot).toLowerCase() : '';
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

/**
 * Rejects absolute paths, traversal segments, Windows separators, null bytes
 * and control characters.
 */
export function isSafeArchiveEntryPath(entryPath: string): boolean {
  if (typeof entryPath !== 'string') return false;
  const trimmed = entryPath.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('\\')) return false;
  if (trimmed.includes('..')) return false;
  if (trimmed.includes('\\')) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (/^[a-zA-Z]:/.test(trimmed)) return false;
  return true;
}

function assetSlots(pack: PackManifest): AssetSlot[] {
  const slots: AssetSlot[] = [
    { get: () => pack.assets.logo, set: (ref) => { pack.assets.logo = ref as unknown as AssetRef; } },
    { get: () => pack.assets.title, set: (ref) => { pack.assets.title = ref as unknown as AssetRef; } },
  ];
  for (const theme of pack.themes) {
    slots.push(
      { get: () => theme.avatar, set: (ref) => { theme.avatar = ref as unknown as AssetRef; } },
      { get: () => theme.wallpaper, set: (ref) => { theme.wallpaper = ref as unknown as AssetRef; } },
    );
  }
  for (const tool of pack.capabilities?.customTools ?? []) {
    slots.push({ get: () => tool.icon, set: (ref) => { tool.icon = ref as unknown as AssetRef; } });
  }
  return slots;
}

function inferAssetExtension(blob: Blob, ref: AssetRef): string {
  const mime = (blob.type || '').split(';')[0].trim().toLowerCase();
  const byMime = EXT_BY_MIME[mime];
  if (byMime) return byMime;

  const source = ref.type === 'builtin' ? ref.path : ref.type === 'idb' ? ref.key : '';
  const match = /\.([a-zA-Z0-9]+)$/.exec(source);
  const ext = match ? `.${match[1].toLowerCase()}` : '';
  return ALLOWED_IMAGE_EXTS.includes(ext) ? ext : '.bin';
}

function archivePathOf(ref: unknown): string | null {
  if (typeof ref === 'string') {
    return ref.startsWith('assets/') ? ref : null;
  }
  if (isRecord(ref) && ref.type === 'archive' && typeof ref.path === 'string') {
    return ref.path;
  }
  return null;
}

/**
 * Packs a manifest and every asset that can be materialized into a standard
 * ZIP archive (`manifest.json` + `assets/...`).
 *
 * - `idb` assets are read from the asset store and embedded.
 * - `builtin` assets are embedded when `fetchBuiltinAsset` resolves them,
 *   otherwise the original builtin reference is kept.
 * - `url` assets are always kept as URLs.
 */
export async function exportPackToZip(
  pack: PackManifest,
  options: ExportPackOptions = {},
): Promise<Uint8Array> {
  const manifest = JSON.parse(JSON.stringify(pack)) as PackManifest;
  // Installation URLs can contain private query parameters; never share them.
  delete manifest.remoteMeta;
  const files: Record<string, Uint8Array> = {};
  const embedded = new Map<string, string>();
  let counter = 0;

  for (const slot of assetSlots(manifest)) {
    const ref = slot.get();
    if (ref.type === 'archive' || ref.type === 'url') continue;
    const identity = ref.type === 'idb' ? `idb:${ref.key}` : `builtin:${ref.path}`;
    const existingPath = embedded.get(identity);
    if (existingPath) {
      slot.set({ type: 'archive', path: existingPath });
      continue;
    }

    let blob: Blob | null = null;
    if (ref.type === 'idb') {
      blob = await getAssetBlob(ref.key, true);
    } else if (ref.type === 'builtin') {
      try {
        blob = await options.fetchBuiltinAsset?.(ref.path) ?? null;
      } catch (error) {
        if (options.requireBuiltinAssets) throw error;
        console.warn('[packCodec] keeping builtin reference', ref.path, error);
      }
      if (!blob && options.requireBuiltinAssets) throw new Error(`无法读取内置资源：${ref.path}`);
    }
    if (!blob) continue;

    const archivePath = `assets/asset-${++counter}${inferAssetExtension(blob, ref)}`;
    if (!isAllowedImageEntry(archivePath)) throw new Error(`不支持的资源类型：${blob.type || identity}`);
    files[archivePath] = new Uint8Array(await blob.arrayBuffer());
    embedded.set(identity, archivePath);
    slot.set({ type: 'archive', path: archivePath });
  }

  files[MANIFEST_ENTRY] = strToU8(JSON.stringify(manifest, null, 2));
  return zipSync(files, { level: 6 });
}

/**
 * Imports a pack ZIP into the asset store and the pack registry.
 *
 * The archive is validated before anything is written: path safety, single
 * file size, total uncompressed size (ZIP-bomb guard) and an image-only
 * extension whitelist. Assets referenced by the archive manifest are stored
 * under `pack:<targetId>:<attempt>:<slot>` and rewritten to `idb` references.
 */
export async function importPackFromZip(
  zipBytes: Uint8Array,
  registry: PackRegistry,
  options: ImportPackOptions = {},
): Promise<ImportPackResult> {
  if (!isUint8Array(zipBytes)) {
    return { ok: false, errors: ['zip: must be a Uint8Array'] };
  }
  if (zipBytes.byteLength > MAX_PACK_ZIP_BYTES) {
    return { ok: false, errors: [`zip: exceeds the ${MAX_PACK_ZIP_BYTES} byte limit`] };
  }

  const seen = new Set<string>();
  let duplicate = false;
  let declaredTotal = 0;
  let oversizedEntry: string | null = null;
  let declaredTotalExceeded = false;
  const filter = (file: UnzipFileInfo): boolean => {
    if (seen.has(file.name)) {
      duplicate = true;
      return false;
    }
    seen.add(file.name);
    if (file.originalSize > MAX_SINGLE_FILE_BYTES) {
      oversizedEntry ??= file.name;
      return false;
    }
    declaredTotal += file.originalSize;
    if (declaredTotal > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      declaredTotalExceeded = true;
      return false;
    }
    return true;
  };

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zipBytes, { filter });
  } catch {
    return { ok: false, errors: ['zip: failed to decompress'] };
  }

  if (duplicate) return { ok: false, errors: ['zip: duplicate entry name'] };
  if (oversizedEntry !== null) {
    return {
      ok: false,
      errors: [`zip entry "${oversizedEntry}": exceeds the ${MAX_SINGLE_FILE_BYTES} byte limit`],
    };
  }
  if (declaredTotalExceeded) {
    return { ok: false, errors: ['zip: total uncompressed size exceeds the limit'] };
  }

  const errors: string[] = [];
  const entries = new Map<string, Uint8Array>();
  let totalUncompressed = 0;

  for (const [entryPath, data] of Object.entries(files)) {
    if (!isSafeArchiveEntryPath(entryPath)) {
      errors.push(`zip entry "${entryPath}": unsafe path`);
      continue;
    }
    // Directory entries carry no payload.
    if (entryPath.endsWith('/')) continue;

    if (data.byteLength > MAX_SINGLE_FILE_BYTES) {
      errors.push(`zip entry "${entryPath}": exceeds the ${MAX_SINGLE_FILE_BYTES} byte limit`);
      continue;
    }

    totalUncompressed += data.byteLength;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      errors.push('zip: total uncompressed size exceeds the limit');
      break;
    }

    if (entryPath !== MANIFEST_ENTRY && !isAllowedImageEntry(entryPath)) {
      errors.push(`zip entry "${entryPath}": file type is not allowed`);
      continue;
    }

    entries.set(entryPath, data);
  }

  if (errors.length > 0) return { ok: false, errors };

  const manifestData = entries.get(MANIFEST_ENTRY);
  if (!manifestData) return { ok: false, errors: [`zip: ${MANIFEST_ENTRY} is missing`] };

  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(manifestData));
  } catch {
    return { ok: false, errors: [`${MANIFEST_ENTRY}: invalid JSON`] };
  }
  if (!isRecord(raw)) {
    return { ok: false, errors: [`${MANIFEST_ENTRY}: must be an object`] };
  }
  if (typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id)) {
    return { ok: false, errors: ['manifest.id: must match /^[a-zA-Z0-9_-]{1,64}$/'] };
  }

  if (options.expectedId !== undefined && raw.id !== options.expectedId) {
    return { ok: false, errors: ['manifest.id does not match the remote index'] };
  }
  if (options.expectedVersion !== undefined && raw.version !== options.expectedVersion) {
    return { ok: false, errors: ['manifest.version does not match the remote index'] };
  }
  const requestedId = raw.id;
  const existing = registry.getPackById(requestedId);
  const conflictMode = options.onIdConflict ?? 'rename';
  let targetId = requestedId;
  let expected: PackManifest | null = null;

  if (existing) {
    if (existing.source === 'builtin') {
      if (conflictMode !== 'rename') {
        return { ok: false, errors: [`Pack id "${requestedId}" is reserved by a builtin pack`] };
      }
      targetId = uniquePackId(requestedId, registry.getAllPacks().map((pack) => pack.id));
    } else if (conflictMode === 'rename') {
      targetId = uniquePackId(requestedId, registry.getAllPacks().map((pack) => pack.id));
    } else if (conflictMode === 'reject') {
      return { ok: false, errors: [`Pack id "${requestedId}" already exists`] };
    } else {
      expected = existing;
    }
  }

  // Never write into a live key, even for identical paths or concurrent imports.
  const prefix = `pack:${targetId}:${crypto.randomUUID()}:`;
  const staged = new Map<string, Blob>();
  const keys = new Map<string, string>();
  const assetErrors: string[] = [];

  const stageRef = (holder: Record<string, unknown>, key: string): void => {
    const ref = holder[key];
    // Unembedded IDB references represent empty slots, not access to local blobs.
    if (isRecord(ref) && ref.type === 'idb' && typeof ref.key === 'string' && ref.key.trim()) {
      ref.key = `${prefix}empty-${crypto.randomUUID()}`;
      return;
    }
    const archivePath = archivePathOf(ref);
    if (archivePath === null) return;

    if (!archivePath.startsWith('assets/')) {
      assetErrors.push(`manifest: archive asset "${archivePath}" must live under assets/`);
      return;
    }
    if (!isSafeArchiveEntryPath(archivePath) || !entries.has(archivePath)) {
      assetErrors.push(`manifest: archive asset "${archivePath}" is missing or unsafe`);
      return;
    }

    let assetStoreKey = keys.get(archivePath);
    if (!assetStoreKey) {
      assetStoreKey = prefix + keys.size;
      keys.set(archivePath, assetStoreKey);
      staged.set(assetStoreKey, new Blob([entries.get(archivePath)!], { type: mimeForEntry(archivePath) }));
    }
    holder[key] = { type: 'idb', key: assetStoreKey };
  };

  const assets = isRecord(raw.assets) ? raw.assets : null;
  if (assets) {
    stageRef(assets, 'logo');
    stageRef(assets, 'title');
  }
  if (Array.isArray(raw.themes)) {
    for (const theme of raw.themes) {
      if (!isRecord(theme)) continue;
      stageRef(theme, 'avatar');
      stageRef(theme, 'wallpaper');
    }
  }
  const capabilities = isRecord(raw.capabilities) ? raw.capabilities : null;
  if (capabilities && Array.isArray(capabilities.customTools)) {
    for (const tool of capabilities.customTools) {
      if (isRecord(tool)) stageRef(tool, 'icon');
    }
  }

  if (assetErrors.length > 0) return { ok: false, errors: assetErrors };

  raw.id = targetId;
  raw.source = options.source ?? 'local';
  if (options.remoteMeta) raw.remoteMeta = options.remoteMeta;
  else if (raw.source === 'local') delete raw.remoteMeta;

  let result: ImportPackResult;
  try {
    result = await commitNewAssets(staged, async () => {
      const saved = await registry.upsertCustomPack(raw, expected);
      return saved?.ok && saved.manifest ? saved : { ok: false, errors: saved?.errors ?? ['pack: import failed'] };
    });
  } catch (error) {
    return { ok: false, errors: [`pack: ${error instanceof Error ? error.message : String(error)}`] };
  }
  if (result.ok && expected) {
    const obsolete = collectIdbKeys(expected);
    for (const pack of registry.getAllPacks()) {
      for (const key of collectIdbKeys(pack)) obsolete.delete(key);
    }
    for (const key of obsolete) {
      if (key.startsWith(`pack:${targetId}:`)) {
        await deleteAssetBlob(key).catch(error => console.warn('[packCodec] asset cleanup failed', key, error));
      }
    }
  }
  return result;
}
