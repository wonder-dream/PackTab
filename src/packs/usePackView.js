import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { AssetUrlPool } from '../framework/index';
import { DEFAULT_BACKDROP_STYLE, getAppPackRegistry } from './builtinPacks';
import { APP_CONFIG } from '../utils/appConfig.js';
import { asMember, normalizeProject, storage } from '../utils/util.js';

// 每个页面独立持有 URL；注册表只共享清单，不共享 Blob 生命周期。
export function usePackView({ includeLogos = false } = {}) {
  const registry = getAppPackRegistry();
  const pool = new AssetUrlPool();
  const keys = APP_CONFIG.STORAGE_KEYS;
  const allPacks = shallowRef(registry.getAllPacks());
  const currentProject = ref();
  const selectedMember = ref();
  const hasPacks = computed(() => allPacks.value.length > 0);
  const currentPack = computed(() => allPacks.value.find(pack => pack.id === currentProject.value));
  const currentTheme = computed(() => currentPack.value?.themes?.find(t => t.id === selectedMember.value));
  const members = computed(() => currentPack.value?.themes.map(theme => ({
    ...asMember(theme), avatar: theme.avatar
  })) ?? []);

  // 未加载的自定义包不能提前归一到内置包（尤其不能回写主题或发起动态请求）。
  function restoreSelection(ready) {
    const project = storage.getString(keys.CURRENT_PROJECT) || APP_CONFIG.DEFAULTS.CURRENT_PROJECT;
    currentProject.value = ready ? normalizeProject(project) : project;
    const saved = storage.getString(keys.DEFAULT_MEMBER);
    selectedMember.value = registry.getTheme(currentProject.value, saved)?.id
      ?? registry.getDefaultTheme(currentProject.value)?.id;
  }
  restoreSelection(false);

  const urls = reactive(new Map());
  function assetUrl(asset) {
    if (!asset) return undefined;
    if (asset.type === 'idb') return urls.get(asset.key);
    const url = pool.resolveSync(asset);
    if (asset.type === 'builtin') {
      const path = String(url || '').replace(/^\/+/, '');
      return path ? '/' + path : '';
    }
    return url;
  }
  const wallpaper = computed(() => assetUrl(currentTheme.value?.wallpaper));
  const wallpaperStyle = computed(() => wallpaper.value ? `url(${JSON.stringify(wallpaper.value)})` : 'none');
  // 零资源包（或当前包无壁纸）时回退到框架默认背景，页面永远有可用的背景样式。
  const backdropStyle = computed(() => {
    if (!currentPack.value || !wallpaper.value) return DEFAULT_BACKDROP_STYLE;
    return {
      backgroundImage: wallpaperStyle.value,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat'
    };
  });

  let activeKeys = new Set();
  let disposed = false;
  watch([allPacks, currentPack, currentTheme], ([packs, pack, theme]) => {
    const assets = [pack?.assets?.logo, pack?.assets?.title, theme?.wallpaper,
      ...(pack?.themes?.map(t => t.avatar) ?? [])];
    if (includeLogos) assets.push(...packs.map(p => p.assets?.logo));
    const next = new Set(assets.filter(a => a?.type === 'idb').map(a => a.key));
    for (const key of activeKeys) {
      if (!next.has(key)) {
        pool.release(key);
        urls.delete(key);
      }
    }
    activeKeys = next;
    for (const key of next) {
      if (urls.has(key)) continue;
      const asset = { type: 'idb', key };
      pool.resolve(asset).then(url => {
        if (!disposed && url && pool.resolveSync(asset) === url) urls.set(asset.key, url);
      }).catch(error => console.warn('资源加载失败', asset.key, error));
    }
  }, { immediate: true });

  function refresh() {
    if (disposed) return;
    const packs = registry.getAllPacks();
    // 更新清单可能复用原 IDB 键，不能继续展示旧 Blob。
    if (allPacks.value.some(old => !packs.includes(old))) {
      pool.releaseAll();
      urls.clear();
    }
    allPacks.value = packs;
    restoreSelection(true);
  }
  let unsubscribe;
  let removeChromeListeners = () => {};

  // 跨页同步：其它页面保存/删除资源包后，重新读取 IndexedDB 并刷新视图。
  let reloading = false;
  let dirty = false;
  async function reloadCustomPacks() {
    if (disposed) return;
    dirty = true;
    if (reloading) return;
    reloading = true;
    // 合并同一轮通知；读取期间的新写入必须触发尾随重载。
    await Promise.resolve();
    while (dirty && !disposed) {
      dirty = false;
      try {
        await registry.reloadCustomPacks(); // registry.emit 驱动视图刷新
      } catch (error) {
        console.warn('自定义资源包同步失败', error);
      }
    }
    reloading = false;
  }

  function handleChromeStorage(changes, namespace) {
    if (namespace !== 'local' || !changes?.packs_change?.newValue) return;
    reloadCustomPacks();
  }

  function handleRuntimeMessage(message) {
    if (message?.type !== 'PACKS_CHANGE') return;
    reloadCustomPacks();
  }

  onMounted(async () => {
    const ready = registry.init();
    if (typeof chrome !== 'undefined' && chrome?.storage?.onChanged) {
      chrome.storage.onChanged.addListener(handleChromeStorage);
      removeChromeListeners = () => chrome.storage.onChanged.removeListener(handleChromeStorage);
    }
    if (typeof chrome !== 'undefined' && chrome?.runtime?.onMessage) {
      const removeStorageListener = removeChromeListeners;
      chrome.runtime.onMessage.addListener(handleRuntimeMessage);
      removeChromeListeners = () => {
        removeStorageListener();
        chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
      };
    }
    try {
      await ready;
    } catch (error) {
      console.warn('自定义资源包加载失败', error);
    }
    if (disposed) return;
    unsubscribe = registry.subscribe(refresh);
    refresh();
  });

  onBeforeUnmount(() => {
    disposed = true;
    removeChromeListeners();
    unsubscribe?.();
    pool.releaseAll();
  });
  return {
    allPacks, hasPacks, currentPack, currentProject, selectedMember, currentTheme, members,
    assetUrl, wallpaperStyle, backdropStyle
  };
}
