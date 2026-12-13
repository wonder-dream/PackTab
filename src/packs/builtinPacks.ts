import { PackRegistry } from '../framework/index';
import type { AssetRef, PackManifest, ThemeItem } from '../framework/index';

// @ts-ignore -- plain JS config module
import * as gakumasuConfig from '../utils/gakumasuConfig.js';
// @ts-ignore -- plain JS config module
import * as shinymasuConfig from '../utils/shinymasuConfig.js';
// @ts-ignore -- plain JS config module
import { APP_CONFIG } from '../utils/appConfig.js';

interface LegacyProjectConfig {
  members: {
    memberName: string;
    name: string;
    color: string;
    link: string;
    twitter: string;
  }[];
  DEFAULT_MEMBERS: string;
  IMAGE_URL: string;
  HEAD_IMAGE_PREFIX: string;
  APP_NAME: string;
  LOGO: string;
  TITLE: string;
  OFFICE_TWITTER: string;
}

function createPack(config: LegacyProjectConfig, id: string): PackManifest {
  const asset = (file: string): AssetRef => ({ type: 'builtin', path: config.IMAGE_URL + file });
  const themes = config.members.map((member): ThemeItem => ({
    id: member.name,
    displayName: member.memberName,
    color: `#${member.color.toLowerCase()}`,
    avatar: asset(`${config.HEAD_IMAGE_PREFIX}${member.name}.png`),
    wallpaper: asset(`${member.name}.png`),
    link: member.link,
    feedKey: member.twitter,
  }));

  return {
    schemaVersion: 1,
    id,
    source: 'builtin',
    name: config.APP_NAME,
    shortName: config.APP_NAME,
    version: APP_CONFIG.VERSION,
    assets: { logo: asset(config.LOGO), title: asset(config.TITLE) },
    defaultThemeId: config.DEFAULT_MEMBERS,
    themes,
    capabilities: {
      feeds: {
        enabled: true,
        officialLink: config.OFFICE_TWITTER,
        endpoint: APP_CONFIG.TWITTER_API_ENDPOINT,
      },
      events: { enabled: true, endpoint: APP_CONFIG.ASOBI_TICKET_BOOTS },
      effects: { defaultEffect: APP_CONFIG.DEFAULTS.SHOW_SAKURA ? 'sakura' : 'none' },
    },
  } satisfies PackManifest;
}

const currentProject: string = APP_CONFIG.DEFAULTS.CURRENT_PROJECT;
export const BUILTIN_PACKS: PackManifest[] = [
  createPack(gakumasuConfig, 'gakumasu'),
  createPack(shinymasuConfig, 'shinymasu'),
].sort((a, b) => Number(b.id === currentProject) - Number(a.id === currentProject));

let appPackRegistry: PackRegistry | null = null;

export function getAppPackRegistry(): PackRegistry {
  if (!appPackRegistry) {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks(BUILTIN_PACKS);
    appPackRegistry = registry;
  }
  return appPackRegistry;
}
