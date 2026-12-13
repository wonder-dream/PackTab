export type AssetRef =
  | { type: 'builtin'; path: string }
  | { type: 'idb'; key: string }
  | { type: 'url'; url: string };

export type CustomToolItem = {
  id: string;
  title: string;
  icon: AssetRef;
  url: string;
};

export type PackCapabilities = {
  feeds?: { enabled: boolean; label?: string; officialLink?: string; endpoint?: string };
  events?: { enabled: boolean; label?: string; endpoint?: string };
  effects?: { defaultEffect?: string };
  customTools?: CustomToolItem[];
};

export type ThemeItem = {
  id: string;
  displayName: string;
  color: string;
  group?: string;
  avatar: AssetRef;
  wallpaper: AssetRef;
  link?: string;
  feedKey?: string;
  meta?: Record<string, string>;
};

export type PackManifest = {
  schemaVersion: 1;
  id: string;
  source: 'builtin' | 'local' | 'remote';
  name: string;
  shortName: string;
  version: string;
  author?: string;
  description?: string;
  assets: { logo: AssetRef; title: AssetRef };
  defaultThemeId: string;
  themes: ThemeItem[];
  capabilities?: PackCapabilities;
  remoteMeta?: { indexUrl?: string; packUrl?: string; updatedAt?: string };
};

export type ResolvedCapabilities = {
  feeds: { enabled: boolean; label: string; officialLink: string; endpoint: string };
  events: { enabled: boolean; label: string; endpoint: string };
  effects: { defaultEffect: string };
  customTools: CustomToolItem[];
};
