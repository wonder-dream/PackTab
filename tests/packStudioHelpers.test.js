import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  compressImageBlob,
  formatBytes,
  clonePackToCustom,
  createEmptyCustomPackDraft,
  validatePackManifest,
  PackRegistry,
  putAssetBlob,
  getAssetBlob,
  saveCustomPack,
  resetMemoryAssetStoreForTest,
  resetMemoryPackStoreForTest,
} from '../src/framework/index';
import { BUILTIN_PACKS, getAppPackRegistry } from '../src/packs/builtinPacks';

const builtinAsset = (path = 'assets/logo.png') => ({ type: 'builtin', path });

function makeTheme(overrides = {}) {
  return {
    id: 'theme-a',
    displayName: 'Theme A',
    color: '#aabbcc',
    avatar: builtinAsset('themes/a/avatar.png'),
    wallpaper: builtinAsset('themes/a/wallpaper.png'),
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
    assets: {
      logo: builtinAsset('assets/logo.png'),
      title: builtinAsset('assets/title.png'),
    },
    defaultThemeId: 'theme-a',
    themes: [makeTheme()],
    ...overrides,
  };
}

/* ------------------------------------------------------------------ */
/* packless core                                                       */
/* ------------------------------------------------------------------ */

describe('packless core', () => {
  it('ships no builtin packs and the registry degrades safely', () => {
    expect(BUILTIN_PACKS).toEqual([]);

    const registry = getAppPackRegistry();
    expect(registry.getAllPacks()).toEqual([]);
    expect(registry.getDefaultPack()).toBeUndefined();
    expect(registry.getTheme('missing', 'missing')).toBeUndefined();
    expect(registry.getDefaultTheme('missing')).toBeUndefined();
  });
});

/* ------------------------------------------------------------------ */
/* formatBytes                                                         */
/* ------------------------------------------------------------------ */

describe('formatBytes', () => {
  it('formats bytes, kilobytes and megabytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1023)).toBe('1023 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1024 * 1024)).toBe('1 MB');
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1.5 MB');
  });

  it('handles invalid or negative input', () => {
    expect(formatBytes(-1)).toBe('0 B');
    expect(formatBytes(Number.NaN)).toBe('0 B');
    expect(formatBytes(Number.POSITIVE_INFINITY)).toBe('0 B');
  });
});

/* ------------------------------------------------------------------ */
/* compressImageBlob                                                   */
/* ------------------------------------------------------------------ */

describe('compressImageBlob', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let created;
  let revoked;

  beforeEach(() => {
    created = [];
    revoked = [];
    URL.createObjectURL = vi.fn(() => {
      const url = `blob:test-${created.length + 1}`;
      created.push(url);
      return url;
    });
    URL.revokeObjectURL = vi.fn((url) => revoked.push(url));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
    else delete URL.createObjectURL;
    if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
    else delete URL.revokeObjectURL;
  });

  it('returns the original blob when Image is unavailable', async () => {
    vi.stubGlobal('Image', undefined);
    const blob = new Blob(['x']);
    await expect(compressImageBlob(blob)).resolves.toBe(blob);
    expect(created).toHaveLength(0);
  });

  it('returns the original blob when a 2d context is unavailable', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const blob = new Blob(['x']);
    await expect(compressImageBlob(blob)).resolves.toBe(blob);
    expect(created).toHaveLength(0);
  });

  it('returns the original blob when canvas.toBlob is unavailable', async () => {
    const originalToBlob = HTMLCanvasElement.prototype.toBlob;
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    delete HTMLCanvasElement.prototype.toBlob;
    try {
      const blob = new Blob(['x']);
      await expect(compressImageBlob(blob)).resolves.toBe(blob);
      expect(getContext).not.toHaveBeenCalled();
    } finally {
      if (originalToBlob) HTMLCanvasElement.prototype.toBlob = originalToBlob;
    }
  });

  it('returns empty blobs untouched', async () => {
    const empty = new Blob([]);
    await expect(compressImageBlob(empty)).resolves.toBe(empty);
  });

  it('scales, encodes and revokes the object URL', async () => {
    class FakeImage {
      constructor() {
        this.onload = null;
        this.onerror = null;
        this.naturalWidth = 4000;
        this.naturalHeight = 2000;
        this.width = 4000;
        this.height = 2000;
      }
      set src(value) {
        this._src = value;
        Promise.resolve().then(() => this.onload && this.onload());
      }
      get src() {
        return this._src;
      }
    }
    vi.stubGlobal('Image', FakeImage);

    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage });

    const encodes = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      callback,
      type,
      quality
    ) {
      encodes.push({ width: this.width, height: this.height, type, quality });
      const size = quality >= 0.7 ? 300 : 100;
      callback(new Blob(['x'.repeat(size)], { type }));
    });

    const result = await compressImageBlob(new Blob(['source']), {
      maxWidth: 1920,
      maxBytes: 150,
    });

    expect(result.size).toBe(100);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(encodes[0]).toMatchObject({ width: 1920, height: 960, type: 'image/webp' });
    expect(encodes.length).toBeGreaterThan(1);
    expect(encodes.length).toBeLessThanOrEqual(5);
    expect(encodes.at(-1).quality).toBeLessThan(encodes[0].quality);
    expect(revoked).toEqual(created);
  });

  it('falls back when decoding fails, still revoking the URL', async () => {
    class FailingImage {
      constructor() {
        this.onload = null;
        this.onerror = null;
      }
      set src(value) {
        this._src = value;
        Promise.resolve().then(() => this.onerror && this.onerror());
      }
      get src() {
        return this._src;
      }
    }
    vi.stubGlobal('Image', FailingImage);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() });

    const blob = new Blob(['broken']);
    await expect(compressImageBlob(blob)).resolves.toBe(blob);
    expect(created).toHaveLength(1);
    expect(revoked).toEqual(created);
  });
});

/* ------------------------------------------------------------------ */
/* clonePackToCustom                                                   */
/* ------------------------------------------------------------------ */

describe('clonePackToCustom', () => {
  beforeEach(() => {
    resetMemoryAssetStoreForTest();
    resetMemoryPackStoreForTest();
  });

  it('clones a builtin pack into a valid local pack', async () => {
    const builtin = makePack({ id: 'builtin-pack', source: 'builtin' });

    const cloned = await clonePackToCustom(builtin, {
      newId: 'custom-copy',
      newName: 'Custom Copy',
      newShortName: 'Copy',
    });

    expect(cloned.id).toBe('custom-copy');
    expect(cloned.source).toBe('local');
    expect(cloned.name).toBe('Custom Copy');
    expect(cloned.shortName).toBe('Copy');
    expect(validatePackManifest(cloned).valid).toBe(true);
    expect(cloned.assets).toEqual(builtin.assets);
    expect(cloned.themes).toEqual(builtin.themes);
  });

  it('deep-copies the manifest', async () => {
    const builtin = makePack({ id: 'builtin-pack', source: 'builtin' });
    const cloned = await clonePackToCustom(builtin, { newId: 'custom-deep' });

    cloned.themes[0].displayName = 'Mutated';
    expect(builtin.themes[0].displayName).toBe('Theme A');
  });

  it('copies IndexedDB assets under the new pack prefix', async () => {
    const avatarBlob = new Blob(['avatar-bytes']);
    const wallpaperBlob = new Blob(['wallpaper-bytes']);
    await putAssetBlob('pack:source-pack:theme:theme-a:avatar', avatarBlob);
    await putAssetBlob('pack:source-pack:theme:theme-a:wallpaper', wallpaperBlob);

    const source = makePack({
      id: 'source-pack',
      themes: [
        makeTheme({
          avatar: { type: 'idb', key: 'pack:source-pack:theme:theme-a:avatar' },
          wallpaper: { type: 'idb', key: 'pack:source-pack:theme:theme-a:wallpaper' },
        }),
      ],
      capabilities: {
        customTools: [
          {
            id: 'tool-1',
            title: 'Tool One',
            icon: { type: 'url', url: 'https://example.com/icon.png' },
            url: 'https://example.com',
          },
        ],
      },
    });

    const cloned = await clonePackToCustom(source, { newId: 'custom-idb' });
    const theme = cloned.themes[0];

    expect(theme.avatar.type).toBe('idb');
    expect(theme.avatar.key).toMatch(/^pack:custom-idb:/);
    expect(theme.avatar.key).not.toBe('pack:source-pack:theme:theme-a:avatar');
    expect(await getAssetBlob(theme.avatar.key)).not.toBeNull();
    expect((await getAssetBlob(theme.avatar.key)).size).toBe(avatarBlob.size);

    expect(theme.wallpaper.key).toMatch(/^pack:custom-idb:/);
    expect(theme.wallpaper.key).not.toBe(theme.avatar.key);
    expect((await getAssetBlob(theme.wallpaper.key)).size).toBe(wallpaperBlob.size);

    // The source assets stay untouched.
    expect((await getAssetBlob('pack:source-pack:theme:theme-a:avatar')).size).toBe(
      avatarBlob.size
    );

    // URL references are preserved verbatim.
    expect(cloned.capabilities.customTools[0].icon).toEqual({
      type: 'url',
      url: 'https://example.com/icon.png',
    });
    expect(validatePackManifest(cloned).valid).toBe(true);
  });

  it('generates unique timestamp ids by default', async () => {
    const builtin = makePack({ id: 'builtin-pack', source: 'builtin' });
    const first = await clonePackToCustom(builtin);
    const second = await clonePackToCustom(builtin);

    expect(first.id).toMatch(/^custom-\d+$/);
    expect(second.id).toMatch(/^custom-\d+$/);
    expect(first.id).not.toBe(second.id);
  });

  it('avoids ids that already exist in the custom pack store', async () => {
    await saveCustomPack(makePack({ id: 'taken-id' }));
    const builtin = makePack({ id: 'builtin-pack', source: 'builtin' });

    const cloned = await clonePackToCustom(builtin, { newId: 'taken-id' });
    expect(cloned.id).not.toBe('taken-id');
    expect(cloned.id.startsWith('taken-id')).toBe(true);
  });

  it('sanitizes invalid ids', async () => {
    const builtin = makePack({ id: 'builtin-pack', source: 'builtin' });
    const cloned = await clonePackToCustom(builtin, { newId: 'my clone!' });
    expect(cloned.id).toBe('my-clone');
  });

  it('strips remote metadata from clones', async () => {
    const remote = makePack({
      id: 'remote-pack',
      source: 'remote',
      remoteMeta: {
        indexUrl: 'https://example.com/index.json',
        updatedAt: '2024-01-01',
      },
    });

    const cloned = await clonePackToCustom(remote, { newId: 'custom-remote' });
    expect(cloned.source).toBe('local');
    expect(cloned.remoteMeta).toBeUndefined();
    expect(validatePackManifest(cloned).valid).toBe(true);
  });

  it('rejects invalid source manifests', async () => {
    await expect(clonePackToCustom({ id: 'broken' })).rejects.toThrow(
      /invalid pack manifest/i
    );
  });
});

/* ------------------------------------------------------------------ */
/* createEmptyCustomPackDraft                                          */
/* ------------------------------------------------------------------ */

describe('createEmptyCustomPackDraft', () => {
  beforeEach(() => {
    resetMemoryAssetStoreForTest();
    resetMemoryPackStoreForTest();
  });

  it('creates a valid empty local pack with one theme', () => {
    const draft = createEmptyCustomPackDraft('draft-pack');
    const result = validatePackManifest(draft);

    expect(result.valid).toBe(true);
    expect(draft.id).toBe('draft-pack');
    expect(draft.source).toBe('local');
    expect(draft.themes).toHaveLength(1);
    expect(draft.defaultThemeId).toBe(draft.themes[0].id);
    expect(draft.schemaVersion).toBe(1);
  });

  it('generates a timestamp id by default and sanitizes bad ids', () => {
    expect(createEmptyCustomPackDraft().id).toMatch(/^custom-\d+$/);
    expect(createEmptyCustomPackDraft('bad id!').id).toBe('bad-id');
  });

  it('round-trips through upsertCustomPack and removeCustomPack', async () => {
    const registry = new PackRegistry();
    const draft = createEmptyCustomPackDraft('studio-pack');

    const saved = await registry.upsertCustomPack(draft);
    expect(saved.ok).toBe(true);
    expect(registry.getPackById('studio-pack')).toBeDefined();

    const removed = await registry.removeCustomPack('studio-pack');
    expect(removed.ok).toBe(true);
    expect(registry.getPackById('studio-pack')).toBeUndefined();
  });
});
