import type {
  AssetRef,
  CustomToolItem,
  PackCapabilities,
  PackManifest,
  ThemeItem,
} from './types';

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const HEX_COLOR_PATTERN = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const MAX_STRING_LENGTH = 2048;
const MAX_PATH_LENGTH = 512;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Only absolute http(s) URLs are considered safe external links.
 */
export function isSafeExternalUrl(url: string): boolean {
  if (typeof url !== 'string' || url.trim().length === 0) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Builtin asset paths must stay relative to the pack: no backslashes,
 * no protocol prefixes and no `..` segments.
 */
export function isSafeBuiltinPath(path: string): boolean {
  if (typeof path !== 'string') return false;
  const trimmed = path.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_PATH_LENGTH) return false;
  if (trimmed.includes('\\') || trimmed.includes('\0')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return false;
  return !trimmed.split('/').some((segment) => segment === '..');
}

/**
 * Normalizes a 3 or 6 digit hex color to lowercase `#rrggbb`.
 */
export function normalizeHexColor(color: string): string | null {
  if (typeof color !== 'string') return null;
  const match = HEX_COLOR_PATTERN.exec(color.trim());
  if (!match) return null;
  let hex = match[1].toLowerCase();
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((char) => char + char)
      .join('');
  }
  return `#${hex}`;
}

function isSafeEndpoint(endpoint: string): boolean {
  if (typeof endpoint !== 'string' || endpoint.trim().length === 0) return false;
  const trimmed = endpoint.trim();
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('\\') && !trimmed.split('/').some((s) => s === '..');
  }
  return isSafeExternalUrl(trimmed);
}

function requireString(
  source: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
  maxLength = 128,
): string {
  const value = source[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    errors.push(`${path}: must be a non-empty string`);
    return '';
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    errors.push(`${path}: must be at most ${maxLength} characters`);
    return trimmed.slice(0, maxLength);
  }
  return trimmed;
}

function readOptionalString(
  source: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
  maxLength = MAX_STRING_LENGTH,
): string | undefined {
  const value = source[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    errors.push(`${path}: must be a string`);
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  if (trimmed.length > maxLength) {
    errors.push(`${path}: must be at most ${maxLength} characters`);
    return trimmed.slice(0, maxLength);
  }
  return trimmed;
}

function readOptionalUrl(
  source: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
  options?: { allowRelative?: boolean },
): string | undefined {
  const value = readOptionalString(source, key, path, errors);
  if (value === undefined) return undefined;
  const allowRelative = options?.allowRelative === true;
  const safe = allowRelative ? isSafeEndpoint(value) : isSafeExternalUrl(value);
  if (!safe) {
    errors.push(`${path}: must be a safe ${allowRelative ? 'endpoint' : 'http(s) URL'}`);
    return undefined;
  }
  return value;
}

function readRequiredBoolean(
  source: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
): boolean {
  const value = source[key];
  if (typeof value !== 'boolean') {
    errors.push(`${path}: must be a boolean`);
    return false;
  }
  return value;
}

function readMeta(raw: unknown, path: string, errors: string[]): Record<string, string> | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!isRecord(raw)) {
    errors.push(`${path}: must be an object of strings`);
    return undefined;
  }
  const meta: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') meta[key] = value;
    else errors.push(`${path}.${key}: must be a string`);
  }
  return Object.keys(meta).length > 0 ? meta : undefined;
}

function validateAssetRef(raw: unknown, path: string, errors: string[]): AssetRef | null {
  if (!isRecord(raw)) {
    errors.push(`${path}: must be an object`);
    return null;
  }
  if (raw.type === 'builtin') {
    if (typeof raw.path !== 'string' || !isSafeBuiltinPath(raw.path)) {
      errors.push(`${path}.path: must be a safe relative path`);
      return null;
    }
    return { type: 'builtin', path: raw.path.trim() };
  }
  if (raw.type === 'idb') {
    if (typeof raw.key !== 'string' || raw.key.trim().length === 0 || raw.key.length > 256) {
      errors.push(`${path}.key: must be a non-empty string (max 256 chars)`);
      return null;
    }
    return { type: 'idb', key: raw.key };
  }
  if (raw.type === 'url') {
    if (typeof raw.url !== 'string' || !isSafeExternalUrl(raw.url)) {
      errors.push(`${path}.url: must be an http(s) URL`);
      return null;
    }
    return { type: 'url', url: raw.url.trim() };
  }
  errors.push(`${path}.type: must be 'builtin', 'idb' or 'url'`);
  return null;
}

function validateTheme(raw: unknown, path: string, errors: string[]): ThemeItem | null {
  if (!isRecord(raw)) {
    errors.push(`${path}: must be an object`);
    return null;
  }
  const id = requireString(raw, 'id', `${path}.id`, errors, 64);
  if (id.length > 0 && !ID_PATTERN.test(id)) {
    errors.push(`${path}.id: must match /^[a-zA-Z0-9_-]{1,64}$/`);
  }
  const displayName = requireString(raw, 'displayName', `${path}.displayName`, errors, 128);

  let color = '';
  if (typeof raw.color !== 'string') {
    errors.push(`${path}.color: must be a hex color`);
  } else {
    const normalized = normalizeHexColor(raw.color);
    if (normalized === null) errors.push(`${path}.color: must be a 3 or 6 digit hex color`);
    else color = normalized;
  }

  const avatar = validateAssetRef(raw.avatar, `${path}.avatar`, errors);
  const wallpaper = validateAssetRef(raw.wallpaper, `${path}.wallpaper`, errors);
  const group = readOptionalString(raw, 'group', `${path}.group`, errors, 64);
  const link = readOptionalUrl(raw, 'link', `${path}.link`, errors);
  const feedKey = readOptionalString(raw, 'feedKey', `${path}.feedKey`, errors, 128);
  const meta = readMeta(raw.meta, `${path}.meta`, errors);

  if (!id || !displayName || !color || !avatar || !wallpaper) return null;

  return {
    id,
    displayName,
    color,
    avatar,
    wallpaper,
    ...(group ? { group } : {}),
    ...(link ? { link } : {}),
    ...(feedKey ? { feedKey } : {}),
    ...(meta ? { meta } : {}),
  };
}

function validateCustomTool(raw: unknown, path: string, errors: string[]): CustomToolItem | null {
  if (!isRecord(raw)) {
    errors.push(`${path}: must be an object`);
    return null;
  }
  const id = requireString(raw, 'id', `${path}.id`, errors, 64);
  if (id.length > 0 && !ID_PATTERN.test(id)) {
    errors.push(`${path}.id: must match /^[a-zA-Z0-9_-]{1,64}$/`);
  }
  const title = requireString(raw, 'title', `${path}.title`, errors, 128);
  const icon = validateAssetRef(raw.icon, `${path}.icon`, errors);

  let url = '';
  if (typeof raw.url !== 'string' || !isSafeExternalUrl(raw.url)) {
    errors.push(`${path}.url: must be an http(s) URL`);
  } else {
    url = raw.url.trim();
  }

  if (!id || !title || !icon || !url) return null;
  return { id, title, icon, url };
}

function validateCapabilities(raw: unknown, errors: string[]): PackCapabilities | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!isRecord(raw)) {
    errors.push('capabilities: must be an object');
    return undefined;
  }
  const capabilities: PackCapabilities = {};

  const feedsRaw = raw.feeds;
  if (feedsRaw !== undefined && feedsRaw !== null) {
    if (!isRecord(feedsRaw)) {
      errors.push('capabilities.feeds: must be an object');
    } else {
      const enabled = readRequiredBoolean(feedsRaw, 'enabled', 'capabilities.feeds.enabled', errors);
      const label = readOptionalString(feedsRaw, 'label', 'capabilities.feeds.label', errors, 64);
      const officialLink = readOptionalUrl(
        feedsRaw,
        'officialLink',
        'capabilities.feeds.officialLink',
        errors,
      );
      const endpoint = readOptionalUrl(
        feedsRaw,
        'endpoint',
        'capabilities.feeds.endpoint',
        errors,
        { allowRelative: true },
      );
      capabilities.feeds = {
        enabled,
        ...(label ? { label } : {}),
        ...(officialLink ? { officialLink } : {}),
        ...(endpoint ? { endpoint } : {}),
      };
    }
  }

  const eventsRaw = raw.events;
  if (eventsRaw !== undefined && eventsRaw !== null) {
    if (!isRecord(eventsRaw)) {
      errors.push('capabilities.events: must be an object');
    } else {
      const enabled = readRequiredBoolean(eventsRaw, 'enabled', 'capabilities.events.enabled', errors);
      const label = readOptionalString(eventsRaw, 'label', 'capabilities.events.label', errors, 64);
      const endpoint = readOptionalUrl(
        eventsRaw,
        'endpoint',
        'capabilities.events.endpoint',
        errors,
        { allowRelative: true },
      );
      capabilities.events = {
        enabled,
        ...(label ? { label } : {}),
        ...(endpoint ? { endpoint } : {}),
      };
    }
  }

  const effectsRaw = raw.effects;
  if (effectsRaw !== undefined && effectsRaw !== null) {
    if (!isRecord(effectsRaw)) {
      errors.push('capabilities.effects: must be an object');
    } else {
      const defaultEffect = readOptionalString(
        effectsRaw,
        'defaultEffect',
        'capabilities.effects.defaultEffect',
        errors,
        64,
      );
      capabilities.effects = {
        ...(defaultEffect ? { defaultEffect } : {}),
      };
    }
  }

  const toolsRaw = raw.customTools;
  if (toolsRaw !== undefined && toolsRaw !== null) {
    if (!Array.isArray(toolsRaw)) {
      errors.push('capabilities.customTools: must be an array');
    } else {
      const tools: CustomToolItem[] = [];
      const seenIds = new Set<string>();
      toolsRaw.forEach((item, index) => {
        const tool = validateCustomTool(item, `capabilities.customTools[${index}]`, errors);
        if (!tool) return;
        if (seenIds.has(tool.id)) {
          errors.push(`capabilities.customTools[${index}].id: duplicate id "${tool.id}"`);
          return;
        }
        seenIds.add(tool.id);
        tools.push(tool);
      });
      capabilities.customTools = tools;
    }
  }

  return capabilities;
}

function validateRemoteMeta(raw: unknown, errors: string[]): PackManifest['remoteMeta'] {
  if (raw === undefined || raw === null) return undefined;
  if (!isRecord(raw)) {
    errors.push('remoteMeta: must be an object');
    return undefined;
  }
  const indexUrl = readOptionalUrl(raw, 'indexUrl', 'remoteMeta.indexUrl', errors);
  const packUrl = readOptionalUrl(raw, 'packUrl', 'remoteMeta.packUrl', errors);
  const updatedAt = readOptionalString(raw, 'updatedAt', 'remoteMeta.updatedAt', errors, 64);
  return {
    ...(indexUrl ? { indexUrl } : {}),
    ...(packUrl ? { packUrl } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
}

export function validatePackManifest(raw: unknown): {
  valid: boolean;
  errors: string[];
  manifest?: PackManifest;
} {
  const errors: string[] = [];
  if (!isRecord(raw)) return { valid: false, errors: ['manifest: must be an object'] };

  if (raw.schemaVersion !== 1) errors.push('schemaVersion: must be 1');

  const id = requireString(raw, 'id', 'id', errors, 64);
  if (id.length > 0 && !ID_PATTERN.test(id)) {
    errors.push('id: must match /^[a-zA-Z0-9_-]{1,64}$/');
  }

  let source: PackManifest['source'] = 'builtin';
  if (raw.source === 'builtin' || raw.source === 'local' || raw.source === 'remote') {
    source = raw.source;
  } else {
    errors.push("source: must be 'builtin', 'local' or 'remote'");
  }

  const name = requireString(raw, 'name', 'name', errors, 128);
  const shortName = requireString(raw, 'shortName', 'shortName', errors, 64);
  const version = requireString(raw, 'version', 'version', errors, 64);
  const author = readOptionalString(raw, 'author', 'author', errors, 128);
  const description = readOptionalString(raw, 'description', 'description', errors, 1024);

  const assetsRaw = raw.assets;
  let logo: AssetRef | null = null;
  let title: AssetRef | null = null;
  if (!isRecord(assetsRaw)) {
    errors.push('assets: must be an object');
  } else {
    logo = validateAssetRef(assetsRaw.logo, 'assets.logo', errors);
    title = validateAssetRef(assetsRaw.title, 'assets.title', errors);
  }

  const themes: ThemeItem[] = [];
  const themeIds = new Set<string>();
  const themesRaw = raw.themes;
  if (!Array.isArray(themesRaw) || themesRaw.length === 0) {
    errors.push('themes: must be a non-empty array');
  } else {
    themesRaw.forEach((item, index) => {
      const theme = validateTheme(item, `themes[${index}]`, errors);
      if (!theme) return;
      if (themeIds.has(theme.id)) {
        errors.push(`themes[${index}].id: duplicate id "${theme.id}"`);
        return;
      }
      themeIds.add(theme.id);
      themes.push(theme);
    });
  }

  const defaultThemeId = requireString(raw, 'defaultThemeId', 'defaultThemeId', errors, 64);
  if (defaultThemeId && !themeIds.has(defaultThemeId)) {
    errors.push(`defaultThemeId: "${defaultThemeId}" does not exist in themes`);
  }

  const capabilities = validateCapabilities(raw.capabilities, errors);
  const remoteMeta = validateRemoteMeta(raw.remoteMeta, errors);

  if (errors.length > 0) return { valid: false, errors };
  if (!logo || !title) return { valid: false, errors: ['assets: could not be resolved'] };

  const manifest: PackManifest = {
    schemaVersion: 1,
    id,
    source,
    name,
    shortName,
    version,
    assets: { logo, title },
    defaultThemeId,
    themes,
    ...(author ? { author } : {}),
    ...(description ? { description } : {}),
    ...(capabilities ? { capabilities } : {}),
    ...(remoteMeta ? { remoteMeta } : {}),
  };

  return { valid: true, errors, manifest };
}
