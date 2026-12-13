import type { AssetRef, CustomToolItem, PackManifest, ResolvedCapabilities } from '../schema/types';

const DEFAULT_FEEDS_LABEL = '动态';
const DEFAULT_EVENTS_LABEL = '活动';
const DEFAULT_EFFECT = 'none';

function readString(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function readOptionalString(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function isAssetRef(value: unknown): value is AssetRef {
  if (typeof value !== 'object' || value === null) return false;
  const type = (value as { type?: unknown }).type;
  return type === 'builtin' || type === 'idb' || type === 'url';
}

function sanitizeCustomTools(tools: unknown): CustomToolItem[] {
  if (!Array.isArray(tools)) return [];
  const result: CustomToolItem[] = [];
  const seenIds = new Set<string>();
  for (const tool of tools) {
    if (typeof tool !== 'object' || tool === null) continue;
    const candidate = tool as Partial<CustomToolItem>;
    const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
    const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
    const url = typeof candidate.url === 'string' ? candidate.url.trim() : '';
    const icon = isAssetRef(candidate.icon) ? candidate.icon : null;
    if (!id || !title || !url || icon === null || seenIds.has(id)) continue;
    seenIds.add(id);
    result.push({ id, title, icon, url });
  }
  return result;
}

/**
 * Resolves a pack's optional capabilities into a fully populated shape,
 * falling back to safe defaults for every missing or malformed field.
 */
export function resolveCapabilities(pack: PackManifest | null | undefined): ResolvedCapabilities {
  const capabilities = pack?.capabilities;

  return {
    feeds: {
      enabled: capabilities?.feeds?.enabled === true,
      label: readString(capabilities?.feeds?.label, DEFAULT_FEEDS_LABEL),
      officialLink: readOptionalString(capabilities?.feeds?.officialLink),
      endpoint: readOptionalString(capabilities?.feeds?.endpoint),
    },
    events: {
      enabled: capabilities?.events?.enabled === true,
      label: readString(capabilities?.events?.label, DEFAULT_EVENTS_LABEL),
      endpoint: readOptionalString(capabilities?.events?.endpoint),
    },
    effects: {
      defaultEffect: readString(capabilities?.effects?.defaultEffect, DEFAULT_EFFECT),
    },
    customTools: sanitizeCustomTools(capabilities?.customTools),
  };
}
