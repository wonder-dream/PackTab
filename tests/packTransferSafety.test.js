import { beforeEach, expect, it, vi } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import {
  MAX_PACK_ZIP_BYTES, PackRegistry, createEmptyCustomPackDraft, exportPackToZip,
  fetchRemotePackIndex, getAssetBlob, getStorageUsageBytes, importPackFromZip,
  installRemotePack, putAssetBlob, resetMemoryAssetStoreForTest, resetMemoryPackStoreForTest,
} from '../src/framework/index';

const indexUrl = 'https://example.org/pack-index.json';
const entry = { id: 'demo', version: '1.0.0', packUrl: 'https://example.org/demo.zip' };

beforeEach(() => {
  resetMemoryAssetStoreForTest();
  resetMemoryPackStoreForTest();
});

function builtinPack() {
  const pack = createEmptyCustomPackDraft(entry.id);
  pack.assets.logo = { type: 'builtin', path: 'logo.png' };
  return pack;
}

it('preserves colliding and unrelated assets on failed overwrite, then replaces only the old logo', async () => {
  const registry = new PackRegistry();
  const original = builtinPack();
  const key = 'pack:demo:asset-1.png';
  original.assets.logo = { type: 'idb', key };
  await putAssetBlob(key, new Blob(['old']));
  await putAssetBlob('pack:demo:other', new Blob(['other']));
  expect((await registry.upsertCustomPack(original)).ok).toBe(true);
  const zip = await exportPackToZip(builtinPack(), {
    fetchBuiltinAsset: async () => new Blob(['new'], { type: 'image/png' }),
  });
  const update = () => importPackFromZip(zip, registry, { onIdConflict: 'overwrite' });
  vi.spyOn(registry, 'upsertCustomPack').mockRejectedValueOnce(new Error('commit failed'));
  expect((await update()).ok).toBe(false);
  expect(await (await getAssetBlob(key)).text()).toBe('old');
  expect(await getStorageUsageBytes()).toBe(8);
  const result = await update();
  expect(result.ok).toBe(true);
  expect(await (await getAssetBlob(result.manifest.assets.logo.key)).text()).toBe('new');
  expect(await getAssetBlob(key)).toBeNull();
  expect(await (await getAssetBlob('pack:demo:other')).text()).toBe('other');
});

it('keeps builtin references on fetch exceptions unless a complete archive is required', async () => {
  const fetchBuiltinAsset = async () => { throw new Error('offline'); };
  const pack = builtinPack();
  const bytes = await exportPackToZip(pack, { fetchBuiltinAsset });
  expect(JSON.parse(strFromU8(unzipSync(bytes)['manifest.json'])).assets.logo).toEqual(pack.assets.logo);
  await expect(exportPackToZip(pack, { fetchBuiltinAsset, requireBuiltinAssets: true })).rejects.toThrow('offline');
});

it.each([ [503, 0, /503/], [200, MAX_PACK_ZIP_BYTES + 1, /limit/] ])(
  'rejects HTTP %i with length %i before reading either response body', async (status, length, reason) => {
    const json = vi.fn();
    const arrayBuffer = vi.fn();
    const fetchImpl = async () => ({ ok: status === 200, status, headers: { get: () => String(length) }, json, arrayBuffer });
    expect((await fetchRemotePackIndex(indexUrl, fetchImpl)).error).toMatch(reason);
    expect((await installRemotePack(entry, new PackRegistry(), { fetchImpl })).errors[0]).toMatch(reason);
    expect(json).not.toHaveBeenCalled();
    expect(arrayBuffer).not.toHaveBeenCalled();
  },
);

it('times out stalled body reads and aborts the request', async () => {
  vi.useFakeTimers();
  try {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }));
    const result = fetchRemotePackIndex(indexUrl, fetchImpl);
    await vi.runAllTimersAsync();
    expect((await result).error).toMatch(/timed out/);
    expect(fetchImpl.mock.calls[0][1].signal.aborted).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

it('does not allow a remote ZIP to target a different pack', async () => {
  const registry = new PackRegistry();
  const bytes = await exportPackToZip(createEmptyCustomPackDraft('different'));
  const fetchImpl = async () => ({ ok: true, status: 200, arrayBuffer: async () => bytes.slice().buffer });
  const result = await installRemotePack(entry, registry, { fetchImpl, onIdConflict: 'overwrite' });
  expect(result.errors[0]).toMatch(/manifest.id/);
  expect(registry.getAllPacks()).toEqual([]);
});
