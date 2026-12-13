import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  validatePackManifest,
  isSafeBuiltinPath,
  isSafeExternalUrl,
  normalizeHexColor,
  AssetUrlPool,
  PackRegistry,
  EffectRegistry,
  resolveCapabilities,
  putAssetBlob,
  getAssetBlob,
  deleteAssetBlob,
  deleteAssetsByPrefix,
  getStorageUsageBytes,
  resetMemoryAssetStoreForTest,
  resetMemoryPackStoreForTest,
  saveCustomPack,
} from '../src/framework/index';
import { BUILTIN_PACKS } from '../src/packs/builtinPacks';

const builtinAsset = (path = 'assets/logo.png') => ({ type: 'builtin', path });

function makeTheme(overrides = {}) {
  return {
    id: 'theme-a',
    displayName: 'Theme A',
    color: '#abc',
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

function makeBuiltinPack(overrides = {}) {
  return makePack({ id: 'builtin-pack', source: 'builtin', ...overrides });
}

function makeEffect() {
  return { start: vi.fn(), stop: vi.fn(), isRunning: vi.fn(() => false) };
}

/* ------------------------------------------------------------------ */
/* validatePackManifest                                                */
/* ------------------------------------------------------------------ */

describe('validatePackManifest', () => {
  it('accepts a well-formed manifest', () => {
    const result = validatePackManifest(makePack());
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.manifest.id).toBe('test-pack');
    expect(result.manifest.source).toBe('local');
    expect(result.manifest.themes).toHaveLength(1);
  });

  it('rejects an invalid pack id', () => {
    for (const id of ['bad id!', '', 'a'.repeat(65), '中文ID']) {
      const result = validatePackManifest(makePack({ id }));
      expect(result.valid).toBe(false);
      expect(result.errors.some((error) => error.startsWith('id:'))).toBe(true);
    }
  });

  it('rejects empty themes', () => {
    const result = validatePackManifest(makePack({ themes: [] }));
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('themes: must be a non-empty array');
  });

  it('rejects duplicate theme ids', () => {
    const result = validatePackManifest(
      makePack({
        themes: [makeTheme({ id: 'dup' }), makeTheme({ id: 'dup', displayName: 'Second' })],
        defaultThemeId: 'dup',
      })
    );
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.includes('duplicate id "dup"'))).toBe(true);
  });

  it('rejects a defaultThemeId that does not exist', () => {
    const result = validatePackManifest(makePack({ defaultThemeId: 'missing' }));
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.includes('"missing" does not exist'))).toBe(true);
  });

  it('accepts 3 and 6 digit hex colors with or without #', () => {
    for (const color of ['#abc', 'abc', '#AABBCC', 'AABBCC', '#f0a']) {
      const result = validatePackManifest(makePack({ themes: [makeTheme({ color })] }));
      expect(result.valid).toBe(true);
      expect(result.manifest.themes[0].color).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(normalizeHexColor('#f0a')).toBe('#ff00aa');
    expect(normalizeHexColor('123456')).toBe('#123456');
  });

  it('rejects invalid colors', () => {
    for (const color of ['red', '#abcd', '#ggg', '12345', '']) {
      const result = validatePackManifest(makePack({ themes: [makeTheme({ color })] }));
      expect(result.valid).toBe(false);
      expect(result.errors.some((error) => error.includes('color'))).toBe(true);
    }
  });

  it('rejects javascript: and data: URLs', () => {
    const jsLink = validatePackManifest(
      makePack({ themes: [makeTheme({ link: 'javascript:alert(1)' })] })
    );
    expect(jsLink.valid).toBe(false);
    expect(jsLink.errors.some((error) => error.includes('themes[0].link'))).toBe(true);

    for (const url of ['javascript:alert(1)', 'data:text/html;base64,PHNjcmlwdD4=']) {
      const result = validatePackManifest(
        makePack({ assets: { logo: { type: 'url', url }, title: builtinAsset() } })
      );
      expect(result.valid).toBe(false);
      expect(result.errors.some((error) => error.includes('assets.logo.url'))).toBe(true);
    }
  });

  it('rejects builtin paths containing .. traversal', () => {
    for (const path of ['../secret.png', 'themes/../../etc/passwd', 'a/../b.png']) {
      const result = validatePackManifest(
        makePack({ assets: { logo: { type: 'builtin', path }, title: builtinAsset() } })
      );
      expect(result.valid).toBe(false);
      expect(result.errors.some((error) => error.includes('assets.logo.path'))).toBe(true);
    }
    expect(isSafeBuiltinPath('themes/a.png')).toBe(true);
    expect(isSafeBuiltinPath('../a.png')).toBe(false);
    expect(isSafeExternalUrl('https://example.com')).toBe(true);
    expect(isSafeExternalUrl('data:text/plain,x')).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
/* AssetStore                                                          */
/* ------------------------------------------------------------------ */

describe('AssetStore', () => {
  beforeEach(() => {
    resetMemoryAssetStoreForTest();
  });

  it('puts, gets and deletes blobs', async () => {
    const blob = new Blob(['hello']);
    await putAssetBlob('asset-1', blob);
    expect(await getAssetBlob('asset-1')).toBe(blob);
    await deleteAssetBlob('asset-1');
    expect(await getAssetBlob('asset-1')).toBeNull();
  });

  it('rejects empty keys', async () => {
    await expect(putAssetBlob('', new Blob(['x']))).rejects.toThrow('Asset key must be a non-empty string');
    await expect(getAssetBlob('   ')).rejects.toThrow('Asset key must be a non-empty string');
    await expect(deleteAssetsByPrefix('')).rejects.toThrow('Asset key prefix must be a non-empty string');
  });

  it('deletes assets by prefix and reports storage usage', async () => {
    await putAssetBlob('pack:a:1', new Blob(['12345']));
    await putAssetBlob('pack:a:2', new Blob(['123']));
    await putAssetBlob('pack:b:1', new Blob(['1']));
    expect(await getStorageUsageBytes()).toBe(9);

    await deleteAssetsByPrefix('pack:a:');
    expect(await getAssetBlob('pack:a:1')).toBeNull();
    expect(await getAssetBlob('pack:a:2')).toBeNull();
    expect(await getAssetBlob('pack:b:1')).not.toBeNull();
    expect(await getStorageUsageBytes()).toBe(1);
  });
});

/* ------------------------------------------------------------------ */
/* AssetUrlPool                                                        */
/* ------------------------------------------------------------------ */

describe('AssetUrlPool', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let created;
  let revoked;

  beforeEach(() => {
    resetMemoryAssetStoreForTest();
    created = [];
    revoked = [];
    URL.createObjectURL = vi.fn(() => {
      const url = `blob:mock-${created.length + 1}`;
      created.push(url);
      return url;
    });
    URL.revokeObjectURL = vi.fn((url) => revoked.push(url));
  });

  afterEach(() => {
    if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
    else delete URL.createObjectURL;
    if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
    else delete URL.revokeObjectURL;
  });

  it('resolves builtin and url refs without creating ObjectURLs', async () => {
    const pool = new AssetUrlPool();
    expect(await pool.resolve({ type: 'builtin', path: '/img/a.png' })).toBe('/img/a.png');
    expect(await pool.resolve({ type: 'url', url: 'https://example.com/a.png' })).toBe(
      'https://example.com/a.png'
    );
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('reuses the same ObjectURL for repeated resolves', async () => {
    const pool = new AssetUrlPool();
    await putAssetBlob('avatar', new Blob(['x']));
    const ref = { type: 'idb', key: 'avatar' };

    const first = await pool.resolve(ref);
    const second = await pool.resolve(ref);
    expect(first).toBe('blob:mock-1');
    expect(second).toBe(first);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(pool.getActiveObjectUrlCount()).toBe(1);
    expect(pool.resolveSync(ref)).toBe(first);
  });

  it('shares one ObjectURL between concurrent resolves', async () => {
    const pool = new AssetUrlPool();
    await putAssetBlob('avatar', new Blob(['x']));
    const ref = { type: 'idb', key: 'avatar' };

    const [a, b] = await Promise.all([pool.resolve(ref), pool.resolve(ref)]);
    expect(a).toBe(b);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('returns an empty string for a missing blob', async () => {
    const pool = new AssetUrlPool();
    expect(await pool.resolve({ type: 'idb', key: 'missing' })).toBe('');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(pool.getActiveObjectUrlCount()).toBe(0);
  });

  it('revokes ObjectURLs on release and releaseAll', async () => {
    const pool = new AssetUrlPool();
    await putAssetBlob('a', new Blob(['a']));
    await putAssetBlob('b', new Blob(['b']));
    const a = await pool.resolve({ type: 'idb', key: 'a' });
    const b = await pool.resolve({ type: 'idb', key: 'b' });

    pool.release('a');
    expect(revoked).toEqual([a]);
    expect(pool.getActiveObjectUrlCount()).toBe(1);

    pool.releaseAll();
    expect(revoked).toEqual([a, b]);
    expect(pool.getActiveObjectUrlCount()).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* PackRegistry                                                        */
/* ------------------------------------------------------------------ */

describe('PackRegistry', () => {
  beforeEach(() => {
    resetMemoryPackStoreForTest();
    resetMemoryAssetStoreForTest();
  });

  it('registers builtin packs and rejects invalid ones', () => {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks([makeBuiltinPack()]);
    expect(registry.getPackById('builtin-pack').source).toBe('builtin');

    expect(() => registry.registerBuiltinPacks([makePack({ source: 'builtin', themes: [] })])).toThrow(
      /Invalid builtin pack/
    );
    expect(() => registry.registerBuiltinPacks([makePack({ source: 'local' })])).toThrow(
      /Expected builtin source/
    );
  });

  it('initializes custom packs exactly once', async () => {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks([makeBuiltinPack()]);
    await saveCustomPack(makePack({ id: 'custom-x' }));

    const listener = vi.fn();
    registry.subscribe(listener);

    const first = registry.init();
    const second = registry.init();
    expect(second).toBe(first);
    await Promise.all([first, second]);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(registry.getPackById('custom-x')).toBeDefined();
    expect(registry.getAllPacks().filter((pack) => pack.id === 'custom-x')).toHaveLength(1);
  });

  it('validates and stores custom packs', async () => {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks([makeBuiltinPack()]);

    const invalid = await registry.upsertCustomPack({ id: 'broken' });
    expect(invalid.ok).toBe(false);
    expect(invalid.errors.length).toBeGreaterThan(0);

    const created = await registry.upsertCustomPack(makePack({ id: 'custom-1' }));
    expect(created.ok).toBe(true);
    expect(registry.getPackById('custom-1').name).toBe('Test Pack');

    const updated = await registry.upsertCustomPack(makePack({ id: 'custom-1', name: 'Renamed' }));
    expect(updated.ok).toBe(true);
    expect(registry.getPackById('custom-1').name).toBe('Renamed');
  });

  it('refuses to overwrite a builtin pack', async () => {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks([makeBuiltinPack()]);

    const result = await registry.upsertCustomPack(makePack({ id: 'builtin-pack' }));
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toMatch(/reserved by a builtin pack/);
    expect(registry.getPackById('builtin-pack').source).toBe('builtin');
  });

  it('refuses to remove builtin packs and cleans idb assets for custom packs', async () => {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks([makeBuiltinPack()]);
    await registry.upsertCustomPack(makePack({ id: 'custom-1' }));

    await putAssetBlob('pack:custom-1:logo', new Blob(['logo']));
    await putAssetBlob('pack:custom-1:bg', new Blob(['bg']));
    await putAssetBlob('pack:other:logo', new Blob(['other']));

    const builtinRemoval = await registry.removeCustomPack('builtin-pack');
    expect(builtinRemoval.ok).toBe(false);
    expect(builtinRemoval.reason).toMatch(/cannot be removed/);
    expect(registry.getPackById('builtin-pack')).toBeDefined();

    const missingRemoval = await registry.removeCustomPack('nope');
    expect(missingRemoval.ok).toBe(false);

    const removed = await registry.removeCustomPack('custom-1');
    expect(removed.ok).toBe(true);
    expect(registry.getPackById('custom-1')).toBeUndefined();
    expect(await getAssetBlob('pack:custom-1:logo')).toBeNull();
    expect(await getAssetBlob('pack:custom-1:bg')).toBeNull();
    expect(await getAssetBlob('pack:other:logo')).not.toBeNull();
  });

  it('notifies subscribers until they unsubscribe', () => {
    const registry = new PackRegistry();
    const listener = vi.fn();
    const unsubscribe = registry.subscribe(listener);

    registry.registerBuiltinPacks([makeBuiltinPack()]);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    registry.registerBuiltinPacks([makeBuiltinPack({ id: 'another-pack' })]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('finds themes by feed key case-insensitively', () => {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks([
      makeBuiltinPack({
        themes: [makeTheme({ id: 't1', feedKey: 'Mixed_Case' })],
        defaultThemeId: 't1',
      }),
    ]);

    expect(registry.getThemeByFeedKey('builtin-pack', 'mixed_case').id).toBe('t1');
    expect(registry.getThemeByFeedKey('builtin-pack', 'MIXED_CASE').id).toBe('t1');
    expect(registry.getThemeByFeedKey('builtin-pack', '')).toBeUndefined();
    expect(registry.getThemeByFeedKey('builtin-pack', 'unknown')).toBeUndefined();
    expect(registry.getThemeByFeedKey('unknown-pack', 'mixed_case')).toBeUndefined();
  });
});

/* ------------------------------------------------------------------ */
/* resolveCapabilities                                                 */
/* ------------------------------------------------------------------ */

describe('resolveCapabilities', () => {
  it('resolves a fully populated capability set', () => {
    const resolved = resolveCapabilities(
      makePack({
        capabilities: {
          feeds: {
            enabled: true,
            label: 'News',
            officialLink: 'https://x.com/news',
            endpoint: '/api/feed',
          },
          events: { enabled: true, label: 'Live', endpoint: 'https://events.example.com/live' },
          effects: { defaultEffect: 'sakura' },
          customTools: [
            {
              id: 'tool-1',
              title: 'Tool One',
              icon: { type: 'builtin', path: 'icons/tool.png' },
              url: 'https://tools.example.com',
            },
          ],
        },
      })
    );

    expect(resolved).toEqual({
      feeds: {
        enabled: true,
        label: 'News',
        officialLink: 'https://x.com/news',
        endpoint: '/api/feed',
      },
      events: { enabled: true, label: 'Live', endpoint: 'https://events.example.com/live' },
      effects: { defaultEffect: 'sakura' },
      customTools: [
        {
          id: 'tool-1',
          title: 'Tool One',
          icon: { type: 'builtin', path: 'icons/tool.png' },
          url: 'https://tools.example.com',
        },
      ],
    });
  });

  it('degrades gracefully when capabilities are missing', () => {
    const expected = {
      feeds: { enabled: false, label: '动态', officialLink: '', endpoint: '' },
      events: { enabled: false, label: '活动', endpoint: '' },
      effects: { defaultEffect: 'none' },
      customTools: [],
    };
    expect(resolveCapabilities(makePack())).toEqual(expected);
    expect(resolveCapabilities(null)).toEqual(expected);
    expect(resolveCapabilities(undefined)).toEqual(expected);
  });

  it('sanitizes malformed capability fields', () => {
    const resolved = resolveCapabilities(
      makePack({
        capabilities: {
          feeds: { enabled: 'yes', label: '   ', officialLink: 42, endpoint: '' },
          events: { enabled: true, label: 'Live' },
          effects: { defaultEffect: '  ' },
          customTools: [
            {
              id: 'a',
              title: 'A',
              icon: { type: 'builtin', path: 'a.png' },
              url: 'https://a.example.com',
            },
            {
              id: 'a',
              title: 'Duplicate',
              icon: { type: 'builtin', path: 'b.png' },
              url: 'https://b.example.com',
            },
            { id: 'b', title: 'B', icon: null, url: 'https://b.example.com' },
            null,
          ],
        },
      })
    );

    expect(resolved.feeds.enabled).toBe(false);
    expect(resolved.feeds.label).toBe('动态');
    expect(resolved.feeds.officialLink).toBe('');
    expect(resolved.events).toEqual({ enabled: true, label: 'Live', endpoint: '' });
    expect(resolved.effects.defaultEffect).toBe('none');
    expect(resolved.customTools.map((tool) => tool.id)).toEqual(['a']);
  });
});

/* ------------------------------------------------------------------ */
/* EffectRegistry                                                      */
/* ------------------------------------------------------------------ */

describe('EffectRegistry', () => {
  it('registers, starts and stops effects', () => {
    const registry = new EffectRegistry();
    const effect = makeEffect();
    registry.registerEffect('a', effect);
    expect(registry.listEffects()).toEqual(['a']);

    registry.start('a');
    expect(effect.start).toHaveBeenCalledTimes(1);
    expect(registry.getActiveEffect()).toBe(effect);

    registry.stop();
    expect(effect.stop).toHaveBeenCalledTimes(1);
    expect(registry.getActiveEffect()).toBeNull();

    registry.stop();
    expect(effect.stop).toHaveBeenCalledTimes(1);
    registry.start('missing');
    expect(registry.getActiveEffect()).toBeNull();
  });

  it('stops the previous instance when an effect id is overwritten', () => {
    const registry = new EffectRegistry();
    const first = makeEffect();
    const second = makeEffect();
    registry.registerEffect('x', first);
    registry.start('x');

    registry.registerEffect('x', second);
    expect(first.stop).toHaveBeenCalledTimes(1);
    expect(registry.listEffects()).toEqual(['x']);

    registry.start('x');
    expect(second.start).toHaveBeenCalledTimes(1);
    expect(registry.getActiveEffect()).toBe(second);
  });

  it('switches from one effect to another', () => {
    const registry = new EffectRegistry();
    const a = makeEffect();
    const b = makeEffect();
    registry.registerEffect('a', a);
    registry.registerEffect('b', b);

    registry.start('a');
    registry.start('b');
    expect(a.stop).toHaveBeenCalledTimes(1);
    expect(b.start).toHaveBeenCalledTimes(1);
    expect(registry.getActiveEffect()).toBe(b);
  });

  it('stops every effect with stopAll', () => {
    const registry = new EffectRegistry();
    const a = makeEffect();
    const b = makeEffect();
    registry.registerEffect('a', a);
    registry.registerEffect('b', b);
    registry.start('a');

    registry.stopAll();
    expect(a.stop).toHaveBeenCalledTimes(1);
    expect(b.stop).toHaveBeenCalledTimes(1);
    expect(registry.getActiveEffect()).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* BUILTIN_PACKS                                                       */
/* ------------------------------------------------------------------ */

describe('BUILTIN_PACKS', () => {
  const byId = new Map(BUILTIN_PACKS.map((pack) => [pack.id, pack]));

  it('contains exactly the gakumasu and shinymasu packs', () => {
    expect([...byId.keys()].sort()).toEqual(['gakumasu', 'shinymasu']);
  });

  it.each([
    ['gakumasu', 13, 'TsukimuraTemari'],
    ['shinymasu', 28, 'AsakuraTooru'],
  ])('%s has %i fully populated themes and passes validation', (id, count, defaultId) => {
    const pack = byId.get(id);
    expect(pack).toBeDefined();

    const result = validatePackManifest(pack);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);

    expect(pack.source).toBe('builtin');
    expect(pack.schemaVersion).toBe(1);
    expect(pack.name.length).toBeGreaterThan(0);
    expect(pack.shortName.length).toBeGreaterThan(0);
    expect(pack.version.length).toBeGreaterThan(0);
    expect(pack.assets.logo.type).toBe('builtin');
    expect(pack.assets.title.type).toBe('builtin');

    expect(pack.themes).toHaveLength(count);
    expect(pack.defaultThemeId).toBe(defaultId);
    expect(pack.themes.some((theme) => theme.id === pack.defaultThemeId)).toBe(true);
    expect(new Set(pack.themes.map((theme) => theme.id)).size).toBe(count);
    expect(new Set(pack.themes.map((theme) => theme.feedKey)).size).toBe(count);

    for (const theme of pack.themes) {
      expect(theme.id).toMatch(/^[a-zA-Z0-9_-]+$/);
      expect(theme.displayName.length).toBeGreaterThan(0);
      expect(theme.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(theme.avatar.type).toBe('builtin');
      expect(theme.avatar.path.length).toBeGreaterThan(0);
      expect(theme.wallpaper.type).toBe('builtin');
      expect(theme.wallpaper.path.length).toBeGreaterThan(0);
      expect(theme.link).toMatch(/^https?:\/\//);
      expect(theme.feedKey.length).toBeGreaterThan(0);
    }

    expect(pack.capabilities.feeds.enabled).toBe(true);
    expect(pack.capabilities.feeds.officialLink).toMatch(/^https:\/\//);
    expect(pack.capabilities.feeds.endpoint).toBeTruthy();
    expect(pack.capabilities.events.enabled).toBe(true);
    expect(pack.capabilities.events.endpoint).toBeTruthy();
    expect(['sakura', 'none']).toContain(pack.capabilities.effects.defaultEffect);
  });
});
