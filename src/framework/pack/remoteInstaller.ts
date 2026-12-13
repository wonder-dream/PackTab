import type { PackManifest } from '../schema/types';
import { isSafeExternalUrl } from '../schema/validator';
import type { PackRegistry } from '../registry/packRegistry';
import type { ImportPackResult } from './packCodec';
import { importPackFromZip, MAX_PACK_ZIP_BYTES } from './packCodec';

export interface RemotePackIndexEntry {
  id: string;
  name: string;
  shortName: string;
  version: string;
  description?: string;
  author?: string;
  packUrl: string;
  previewUrl?: string;
  themeCount?: number;
  sizeBytes?: number;
  updatedAt?: string;
}

export interface RemotePackIndex {
  schemaVersion: 1;
  name: string;
  description?: string;
  packs: RemotePackIndexEntry[];
}

export interface FetchRemoteIndexResult {
  ok: boolean;
  index?: RemotePackIndex;
  error?: string;
}

export interface InstallRemotePackOptions {
  indexUrl?: string;
  fetchImpl?: typeof fetch;
  onIdConflict?: 'rename' | 'overwrite' | 'reject';
  /** Pin a UI-confirmed update across the asynchronous download. */
  expectedPack?: PackManifest;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRequiredString(
  source: Record<string, unknown>,
  key: string,
  path: string,
): { value?: string; error?: string } {
  const value = source[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    return { error: `${path}: must be a non-empty string` };
  }
  return { value: value.trim() };
}

function readOptionalString(
  source: Record<string, unknown>,
  key: string,
  path: string,
): { value?: string; error?: string } {
  const value = source[key];
  if (value === undefined || value === null) return {};
  if (typeof value !== 'string') return { error: `${path}: must be a string` };
  const trimmed = value.trim();
  return trimmed.length > 0 ? { value: trimmed } : {};
}

function readOptionalNumber(
  source: Record<string, unknown>,
  key: string,
  path: string,
): { value?: number; error?: string } {
  const value = source[key];
  if (value === undefined || value === null) return {};
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return { error: `${path}: must be a non-negative number` };
  }
  return { value };
}

function parseIndexEntry(raw: unknown, path: string): { entry?: RemotePackIndexEntry; error?: string } {
  if (!isRecord(raw)) return { error: `${path}: must be an object` };

  const id = readRequiredString(raw, 'id', `${path}.id`);
  if (id.error) return { error: id.error };
  const name = readRequiredString(raw, 'name', `${path}.name`);
  if (name.error) return { error: name.error };
  const shortName = readRequiredString(raw, 'shortName', `${path}.shortName`);
  if (shortName.error) return { error: shortName.error };
  const version = readRequiredString(raw, 'version', `${path}.version`);
  if (version.error) return { error: version.error };

  const packUrl = readRequiredString(raw, 'packUrl', `${path}.packUrl`);
  if (packUrl.error) return { error: packUrl.error };
  if (!isSafeExternalUrl(packUrl.value!)) {
    return { error: `${path}.packUrl: must be a safe http(s) URL` };
  }

  const previewUrl = readOptionalString(raw, 'previewUrl', `${path}.previewUrl`);
  if (previewUrl.error) return { error: previewUrl.error };
  if (previewUrl.value !== undefined && !isSafeExternalUrl(previewUrl.value)) {
    return { error: `${path}.previewUrl: must be a safe http(s) URL` };
  }

  const description = readOptionalString(raw, 'description', `${path}.description`);
  if (description.error) return { error: description.error };
  const author = readOptionalString(raw, 'author', `${path}.author`);
  if (author.error) return { error: author.error };
  const updatedAt = readOptionalString(raw, 'updatedAt', `${path}.updatedAt`);
  if (updatedAt.error) return { error: updatedAt.error };

  const themeCount = readOptionalNumber(raw, 'themeCount', `${path}.themeCount`);
  if (themeCount.error) return { error: themeCount.error };
  const sizeBytes = readOptionalNumber(raw, 'sizeBytes', `${path}.sizeBytes`);
  if (sizeBytes.error) return { error: sizeBytes.error };

  return {
    entry: {
      id: id.value!,
      name: name.value!,
      shortName: shortName.value!,
      version: version.value!,
      packUrl: packUrl.value!,
      ...(description.value ? { description: description.value } : {}),
      ...(author.value ? { author: author.value } : {}),
      ...(previewUrl.value ? { previewUrl: previewUrl.value } : {}),
      ...(themeCount.value !== undefined ? { themeCount: themeCount.value } : {}),
      ...(sizeBytes.value !== undefined ? { sizeBytes: sizeBytes.value } : {}),
      ...(updatedAt.value ? { updatedAt: updatedAt.value } : {}),
    },
  };
}

function parseRemotePackIndex(raw: unknown): FetchRemoteIndexResult {
  if (!isRecord(raw)) return { ok: false, error: 'index: must be an object' };
  if (raw.schemaVersion !== 1) return { ok: false, error: 'index.schemaVersion: must be 1' };

  const name = readRequiredString(raw, 'name', 'index.name');
  if (name.error) return { ok: false, error: name.error };
  const description = readOptionalString(raw, 'description', 'index.description');
  if (description.error) return { ok: false, error: description.error };

  const packsRaw = raw.packs;
  if (!Array.isArray(packsRaw)) return { ok: false, error: 'index.packs: must be an array' };

  const ids = new Set<string>();
  const packs: RemotePackIndexEntry[] = [];
  for (let index = 0; index < packsRaw.length; index++) {
    const parsed = parseIndexEntry(packsRaw[index], `index.packs[${index}]`);
    if (!parsed.entry) return { ok: false, error: parsed.error ?? 'index.packs: invalid entry' };
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(parsed.entry.id) || ids.has(parsed.entry.id)) {
      return { ok: false, error: `index.packs[${index}].id: invalid or duplicate id` };
    }
    ids.add(parsed.entry.id);
    packs.push(parsed.entry);
  }

  return {
    ok: true,
    index: {
      schemaVersion: 1,
      name: name.value!,
      packs,
      ...(description.value ? { description: description.value } : {}),
    },
  };
}

const MAX_INDEX_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 30_000;

// Bound decoded bytes as well as Content-Length (absent for chunked transfers).
async function download<T>(
  url: string, fetchImpl: typeof fetch, accept: string, limit: number,
  decode: (response: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('request timed out'));
      controller.abort();
    }, REQUEST_TIMEOUT_MS);
  });
  const checkSize = (size: number) => {
    if (size > limit) throw new Error(`exceeds the ${limit} byte limit`);
  };
  const request = async () => {
    const response = await fetchImpl(url, {
      headers: { accept }, signal: controller.signal, credentials: 'omit',
    });
    if (!response?.ok || response.status < 200 || response.status >= 300) {
      throw new Error(`HTTP ${response?.status ?? 'unknown'}`);
    }
    checkSize(Number(response.headers?.get?.('Content-Length')));
    if (!response.body) return decode(response);

    let size = 0;
    const bounded = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, stream) {
        size += chunk.byteLength;
        checkSize(size);
        stream.enqueue(chunk);
      },
    }));
    return decode(new Response(bounded));
  };
  try {
    return await Promise.race([request(), timeout]);
  } catch (error) {
    controller.abort();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches and validates a remote pack index. Both the index URL and every
 * `packUrl`/`previewUrl` inside it must be absolute http(s) URLs.
 */
export async function fetchRemotePackIndex(
  indexUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<FetchRemoteIndexResult> {
  if (!isSafeExternalUrl(indexUrl)) {
    return { ok: false, error: 'indexUrl: must be a safe http(s) URL' };
  }

  try {
    const raw = await download(indexUrl, fetchImpl, 'application/json', MAX_INDEX_BYTES, r => r.json());
    return parseRemotePackIndex(raw);
  } catch (error) {
    if (error instanceof SyntaxError) return { ok: false, error: 'index: invalid JSON' };
    return { ok: false, error: `index request failed: ${error instanceof Error ? error.message : String(error)}` };
  }
}

/**
 * Downloads a remote pack ZIP and installs it through the standard import
 * pipeline, tagging the resulting manifest with remote metadata.
 */
export async function installRemotePack(
  entry: RemotePackIndexEntry,
  registry: PackRegistry,
  options: InstallRemotePackOptions = {},
): Promise<ImportPackResult> {
  if (!entry || typeof entry !== 'object' || typeof entry.packUrl !== 'string') {
    return { ok: false, errors: ['packUrl: must be a safe http(s) URL'] };
  }
  if (!isSafeExternalUrl(entry.packUrl)) {
    return { ok: false, errors: ['packUrl: must be a safe http(s) URL'] };
  }

  if (!entry.id || !entry.version || (options.indexUrl && !isSafeExternalUrl(options.indexUrl))) {
    return { ok: false, errors: ['Invalid remote pack metadata'] };
  }
  if (entry.sizeBytes !== undefined && entry.sizeBytes > MAX_PACK_ZIP_BYTES) {
    return { ok: false, errors: [`pack: exceeds the ${MAX_PACK_ZIP_BYTES} byte limit`] };
  }
  let zipBytes: Uint8Array;
  try {
    const buffer = await download(entry.packUrl, options.fetchImpl ?? fetch, 'application/zip',
      MAX_PACK_ZIP_BYTES, r => r.arrayBuffer());
    zipBytes = new Uint8Array(buffer);
  } catch (error) {
    return { ok: false, errors: [`pack download failed: ${error instanceof Error ? error.message : String(error)}`] };
  }
  if (options.expectedPack && registry.getPackById(entry.id) !== options.expectedPack) {
    return { ok: false, errors: ['Pack changed during download'] };
  }
  if (zipBytes.byteLength > MAX_PACK_ZIP_BYTES) {
    return { ok: false, errors: [`pack: exceeds the ${MAX_PACK_ZIP_BYTES} byte limit`] };
  }

  const remoteMeta: PackManifest['remoteMeta'] = {
    packUrl: entry.packUrl,
    ...(options.indexUrl ? { indexUrl: options.indexUrl } : {}),
    ...(entry.updatedAt ? { updatedAt: entry.updatedAt } : {}),
  };

  try {
    return await importPackFromZip(zipBytes, registry, {
      source: 'remote', remoteMeta, expectedId: entry.id, expectedVersion: entry.version,
      onIdConflict: options.onIdConflict,
    });
  } catch (error) {
    return { ok: false, errors: [`pack install failed: ${error instanceof Error ? error.message : String(error)}`] };
  }
}
