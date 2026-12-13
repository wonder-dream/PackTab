import { beforeEach, describe, expect, it, vi } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  ALLOWED_IMAGE_EXTS,
  MAX_PACK_ZIP_BYTES,
  MAX_SINGLE_FILE_BYTES,
  PackRegistry,
  exportPackToZip,
  fetchRemotePackIndex,
  getAssetBlob,
  getStorageUsageBytes,
  importPackFromZip,
  installRemotePack,
  isSafeArchiveEntryPath,
  putAssetBlob,
  resetMemoryAssetStoreForTest,
  resetMemoryPackStoreForTest,
} from '../src/framework/index';

const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function builtin(path) {
  return { type: 'builtin', path };
}

function makeTheme(overrides = {}) {
  return {
    id: 'theme-a',
    displayName: 'Theme A',
    color: '#abc',
    avatar: builtin('themes/a/avatar.png'),
    wallpaper: builtin('themes/a/wallpaper.png'),
    ...overrides,
  };
}

function makePack(overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'test-pack',
    source: 'local',
    name: 'Test Pack',
    shortName: 'Test',
    version: '1.0.0',
    assets: { logo: builtin('assets/logo.png'), title: builtin('assets/title.png') },
    defaultThemeId: 'theme-a',
    themes: [makeTheme()],
    ...overrides,
  };
}

function makeIdbPack(id = 'idb-pack') {
  return makePack({
    id,
    assets: {
      logo: { type: 'idb', key: `pack:${id}:logo` },
      title: { type: 'idb', key: `pack:${id}:title` },
    },
    themes: [
      makeTheme({
        avatar: { type: 'idb', key: `pack:${id}:avatar` },
        wallpaper: { type: 'idb', key: `pack:${id}:wallpaper` },
      }),
    ],
  });
}

function manifestEntry(pack) {
  return { 'manifest.json': strToU8(JSON.stringify(pack)) };
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function binaryResponse(bytes) {
  const copy = bytes.slice();
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength),
  };
}

beforeEach(() => {
  resetMemoryAssetStoreForTest();
  resetMemoryPackStoreForTest();
});

describe('isSafeArchiveEntryPath', () => {
  it('accepts relative asset paths', () => {
    expect(isSafeArchiveEntryPath('manifest.json')).toBe(true);
    expect(isSafeArchiveEntryPath('assets/theme/a.png')).toBe(true);
  });

  it('rejects absolute, traversal, backslash and control-character paths', () => {
    for (const path of ['/abs.png', '\\abs.png', '../evil.png', 'assets/../../evil.png', 'assets\\evil.png', 'a\0b.png', 'a\u001fb.png']) {
      expect(isSafeArchiveEntryPath(path), path).toBe(false);
    }
  });
});

describe('pack ZIP codec', () => {
  it('round-trips a pack with idb assets through export and import', async () => {
    const pack = makeIdbPack('roundtrip');
    await putAssetBlob('pack:roundtrip:logo', new Blob(['logo-bytes'], { type: 'image/png' }));
    await putAssetBlob('pack:roundtrip:title', new Blob(['title-bytes'], { type: 'image/png' }));
    await putAssetBlob('pack:roundtrip:avatar', new Blob(['avatar-bytes'], { type: 'image/png' }));
    await putAssetBlob('pack:roundtrip:wallpaper', new Blob(['wallpaper-bytes'], { type: 'image/png' }));

    const zip = await exportPackToZip(pack);
    expect(ArrayBuffer.isView(zip)).toBe(true);
    const entries = unzipSync(zip);
    expect(Object.keys(entries)).toContain('manifest.json');
    expect(Object.keys(entries).filter((key) => key.startsWith('assets/'))).toHaveLength(4);

    const registry = new PackRegistry();
    const result = await importPackFromZip(zip, registry);
    expect(result.ok).toBe(true);
    expect(result.manifest.id).toBe('roundtrip');
    expect(result.manifest.source).toBe('local');
    expect(result.manifest.assets.logo.type).toBe('idb');
    expect(result.manifest.themes[0].avatar.type).toBe('idb');

    const logo = await getAssetBlob(result.manifest.assets.logo.key);
    expect(logo).not.toBeNull();
    expect(await logo.text()).toBe('logo-bytes');
    const wallpaper = await getAssetBlob(result.manifest.themes[0].wallpaper.key);
    expect(await wallpaper.text()).toBe('wallpaper-bytes');
    expect(registry.getPackById('roundtrip')).toBeDefined();
  });

  it('embeds builtin assets when a fetcher is provided', async () => {
    const pack = makePack({ id: 'builtin-embed' });
    const fetchBuiltinAsset = vi.fn(async () => new Blob([new Uint8Array(PNG_BYTES)], { type: 'image/png' }));
    const zip = await exportPackToZip(pack, { fetchBuiltinAsset });
    expect(fetchBuiltinAsset).toHaveBeenCalled();
    const manifest = JSON.parse(strFromU8(unzipSync(zip)['manifest.json']));
    expect(manifest.assets.logo).toEqual({ type: 'archive', path: expect.stringMatching(/^assets\//) });

    const result = await importPackFromZip(zip, new PackRegistry());
    expect(result.ok).toBe(true);
    expect(result.manifest.assets.logo.type).toBe('idb');
  });

  it('rejects path traversal entries', async () => {
    for (const evilPath of ['../evil.png', '/abs.png']) {
      const zip = zipSync({ ...manifestEntry(makePack({ id: 'traversal' })), [evilPath]: new Uint8Array([1, 2, 3]) });
      const result = await importPackFromZip(zip, new PackRegistry());
      expect(result.ok).toBe(false);
      expect(result.errors.join(' ')).toMatch(/unsafe path/);
    }
  });

  it('rejects dangerous file types', async () => {
    const zip = zipSync({
      ...manifestEntry(makePack({ id: 'dangerous' })),
      'assets/evil.js': strToU8('alert(1)'),
      'assets/evil.html': strToU8('<script>alert(1)</script>'),
      'assets/evil.svg': strToU8('<svg onload="alert(1)"/>'),
    });
    const result = await importPackFromZip(zip, new PackRegistry());
    expect(result.ok).toBe(false);
    for (const name of ['evil.js', 'evil.html', 'evil.svg']) {
      expect(result.errors.some((error) => error.includes(name))).toBe(true);
    }
    expect(ALLOWED_IMAGE_EXTS).not.toContain('.svg');
  });

  it('rejects a single file larger than the per-file limit', async () => {
    const zip = zipSync({
      ...manifestEntry(makePack({ id: 'oversized' })),
      'assets/big.png': new Uint8Array(MAX_SINGLE_FILE_BYTES + 1),
    });
    const result = await importPackFromZip(zip, new PackRegistry());
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/byte limit/);
  }, 30000);

  it('rejects ZIP files larger than the compressed limit', async () => {
    const result = await importPackFromZip(new Uint8Array(MAX_PACK_ZIP_BYTES + 1), new PackRegistry());
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/exceeds/);
  });

  it('rejects a ZIP bomb whose total uncompressed size exceeds the limit', async () => {
    const chunk = new Uint8Array(MAX_SINGLE_FILE_BYTES);
    const files = manifestEntry(makePack({ id: 'zip-bomb' }));
    // 11 x 10MB = 110MB uncompressed, above the 100MB total cap.
    for (let index = 0; index < 11; index++) files[`assets/bomb-${index}.png`] = chunk;

    const result = await importPackFromZip(zipSync(files), new PackRegistry());
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/total uncompressed size/);
  }, 60000);

  it('rolls back written assets when the registry commit fails', async () => {
    const pack = makeIdbPack('rollback');
    await putAssetBlob('pack:rollback:logo', new Blob(['logo'], { type: 'image/png' }));
    const zip = await exportPackToZip(pack);

    resetMemoryAssetStoreForTest();
    expect(await getStorageUsageBytes()).toBe(0);

    const registry = new PackRegistry();
    vi.spyOn(registry, 'upsertCustomPack').mockResolvedValue({ ok: false, errors: ['forced failure'] });

    const result = await importPackFromZip(zip, registry);
    expect(result.ok).toBe(false);
    expect(result.errors).toContain('forced failure');
    expect(await getStorageUsageBytes()).toBe(0);
  });

  it('renames on conflict with a builtin pack id', async () => {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks([makePack({ id: 'dup-pack', source: 'builtin' })]);

    const zip = await exportPackToZip(makePack({ id: 'dup-pack' }));
    const result = await importPackFromZip(zip, registry, { onIdConflict: 'rename' });

    expect(result.ok).toBe(true);
    expect(result.manifest.id).toBe('dup-pack-2');
    expect(registry.getPackById('dup-pack')).toBeDefined();
    expect(registry.getPackById('dup-pack-2')).toBeDefined();
  });

  it('rejects on conflict when requested', async () => {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks([makePack({ id: 'dup-reject', source: 'builtin' })]);

    const zip = await exportPackToZip(makePack({ id: 'dup-reject' }));
    const result = await importPackFromZip(zip, registry, { onIdConflict: 'reject' });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/reserved/);
  });
});

describe('remote pack index and installer', () => {
  const validIndex = {
    schemaVersion: 1,
    name: 'Test Index',
    description: 'Remote packs',
    packs: [
      {
        id: 'remote-pack',
        name: 'Remote Pack',
        shortName: 'Remote',
        version: '1.0.0',
        packUrl: 'https://example.com/packs/remote.zip',
        previewUrl: 'https://example.com/packs/remote.png',
        themeCount: 2,
        sizeBytes: 1024,
        updatedAt: '2024-01-01T00:00:00Z',
      },
    ],
  };

  it('parses a valid index', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(validIndex));
    const result = await fetchRemotePackIndex('https://example.com/index.json', fetchImpl);
    expect(result.ok).toBe(true);
    expect(result.index.packs).toHaveLength(1);
    expect(result.index.packs[0].packUrl).toBe('https://example.com/packs/remote.zip');
  });

  it('rejects an unsafe index URL without fetching', async () => {
    const fetchImpl = vi.fn();
    const result = await fetchRemotePackIndex('file:///etc/passwd', fetchImpl);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/indexUrl/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects an unsafe packUrl inside the index', async () => {
    const index = {
      ...validIndex,
      packs: [{ ...validIndex.packs[0], packUrl: 'javascript:alert(1)' }],
    };
    const result = await fetchRemotePackIndex('https://example.com/index.json', async () => jsonResponse(index));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/packUrl/);
  });

  it('rejects malformed index structures', async () => {
    const result = await fetchRemotePackIndex(
      'https://example.com/index.json',
      async () => jsonResponse({ schemaVersion: 2, name: 'Bad', packs: [] }),
    );
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/schemaVersion/);
  });

  it('installs a remote pack end to end', async () => {
    const id = 'remote-install';
    const pack = makeIdbPack(id);
    await putAssetBlob(`pack:${id}:logo`, new Blob(['remote-logo'], { type: 'image/png' }));
    const zip = await exportPackToZip(pack);

    const fetchImpl = vi.fn(async () => binaryResponse(zip));
    const registry = new PackRegistry();
    const entry = {
      id,
      name: 'Remote Install',
      shortName: 'Remote',
      version: '1.0.0',
      packUrl: 'https://example.com/packs/remote-install.zip',
      updatedAt: '2024-02-02T00:00:00Z',
    };

    const result = await installRemotePack(entry, registry, {
      indexUrl: 'https://example.com/index.json',
      fetchImpl,
    });

    expect(result.ok).toBe(true);
    expect(result.manifest.source).toBe('remote');
    expect(result.manifest.remoteMeta).toEqual({
      indexUrl: 'https://example.com/index.json',
      packUrl: entry.packUrl,
      updatedAt: entry.updatedAt,
    });
    const logo = await getAssetBlob(result.manifest.assets.logo.key);
    expect(await logo.text()).toBe('remote-logo');
    expect(registry.getPackById(id).source).toBe('remote');
  });

  it('refuses to download from an unsafe packUrl', async () => {
    const fetchImpl = vi.fn();
    const result = await installRemotePack(
      { id: 'x', name: 'X', shortName: 'X', version: '1.0.0', packUrl: 'javascript:alert(1)' },
      new PackRegistry(),
      { fetchImpl },
    );
    expect(result.ok).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
