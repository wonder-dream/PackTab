import { PackRegistry } from '../framework/index';
import type { PackManifest } from '../framework/index';

/**
 * Packless core：默认不内置任何资源包。
 * 所有内容通过导入/新建资源包安装，框架本身保持 IP 无关。
 */
export const BUILTIN_PACKS: PackManifest[] = [];

/**
 * 未安装任何资源包时的极简默认背景。
 * 保持优雅、低干扰，同时保证 NewTab / Options / Popup 始终有可用背景。
 */
export const DEFAULT_BACKDROP_STYLE = {
  background: 'radial-gradient(circle at 20% 20%, #243b55 0%, #141e30 55%, #0b0f19 100%)',
  backgroundSize: 'cover',
  backgroundRepeat: 'no-repeat'
};

let appPackRegistry: PackRegistry | null = null;

export function getAppPackRegistry(): PackRegistry {
  if (!appPackRegistry) {
    const registry = new PackRegistry();
    registry.registerBuiltinPacks(BUILTIN_PACKS);
    appPackRegistry = registry;
  }
  return appPackRegistry;
}
