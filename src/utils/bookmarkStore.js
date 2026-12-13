import { APP_CONFIG } from './appConfig.js';

export const BOOKMARKS_KEY = APP_CONFIG.STORAGE_KEYS.USER_BOOKMARKS || 'userBookmarks';
export const BOOKMARKS_LOCK_NAME = 'imas-user-bookmarks';
export const MAX_BOOKMARKS = 32;

// 进程内串行队列，作为无 Web Locks 环境（如测试/旧环境）的互斥兜底
let fallbackLockQueue = Promise.resolve();

export function getDefaultBookmarkIcon() {
  return APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL + 'collect.png';
}

export function isValidDomain(domain) {
  if (!domain || typeof domain !== 'string') return false;
  const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?(\.[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?)*$/;
  return domainRegex.test(domain) && domain.length > 3 && domain.length < 255;
}

export function normalizeBookmarkUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return 'https://' + trimmed;
  }
  return trimmed;
}

export function getWebsiteIcon(url) {
  try {
    const normalized = normalizeBookmarkUrl(url);
    if (!normalized) return getDefaultBookmarkIcon();
    const domain = new URL(normalized).hostname;
    if (!isValidDomain(domain)) return getDefaultBookmarkIcon();
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
  } catch (_) {
    return getDefaultBookmarkIcon();
  }
}

// 严格读取：区分“空数据”与“原始数据损坏”，防止写入时静默覆盖损坏数据 (C-02)
export function readBookmarksStrict() {
  const savedStr = localStorage.getItem(BOOKMARKS_KEY);
  if (savedStr === null || savedStr === '') {
    return { ok: true, bookmarks: [] };
  }
  try {
    const parsed = JSON.parse(savedStr);
    if (!Array.isArray(parsed)) {
      return { ok: false, bookmarks: [], error: new Error('书签存储格式非数组') };
    }
    const bookmarks = parsed
      .filter((item) => item && typeof item === 'object')
      .map((bookmark) => ({
        ...bookmark,
        icon: bookmark.icon && String(bookmark.icon).trim()
          ? bookmark.icon
          : getWebsiteIcon(bookmark.url)
      }));
    return { ok: true, bookmarks };
  } catch (error) {
    console.error('解析书签数据失败:', error);
    return { ok: false, bookmarks: [], error };
  }
}

export function loadBookmarks() {
  const result = readBookmarksStrict();
  return result.ok ? result.bookmarks : [];
}

export function saveBookmarks(bookmarks) {
  const list = Array.isArray(bookmarks) ? bookmarks : [];
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list));
  return list;
}

// 使用 Web Locks API 实现跨标签页排他互斥，确保读-改-写原子性 (B-01)
export async function withBookmarkLock(task) {
  if (typeof navigator !== 'undefined' && navigator?.locks?.request) {
    return navigator.locks.request(BOOKMARKS_LOCK_NAME, { mode: 'exclusive' }, task);
  }
  const run = fallbackLockQueue.then(task, task);
  fallbackLockQueue = run.then(() => undefined, () => undefined);
  return run;
}

export async function addBookmarkToStore({ url, title, icon, isCustomIcon = false }) {
  const normalizedUrl = normalizeBookmarkUrl(url);
  if (!normalizedUrl) {
    return { added: false, bookmarks: loadBookmarks(), reason: 'empty_url' };
  }

  return withBookmarkLock(async () => {
    const read = readBookmarksStrict();
    if (!read.ok) {
      return { added: false, bookmarks: [], reason: 'corrupted_storage', error: read.error };
    }

    const latest = read.bookmarks;
    if (latest.length >= MAX_BOOKMARKS) {
      return { added: false, bookmarks: latest, reason: 'limit_reached' };
    }

    const now = Date.now();
    const maxExistingId = latest.reduce((max, b) => (typeof b.id === 'number' && b.id > max ? b.id : max), 0);
    const id = now > maxExistingId ? now : maxExistingId + 1;

    // 仅当明确为自定义图标时保留传入值，否则始终按最终 URL 重新计算真实 favicon (C-01)
    const resolvedIcon = (isCustomIcon && icon && String(icon).trim())
      ? icon
      : getWebsiteIcon(normalizedUrl);

    const newBookmark = {
      id,
      url: normalizedUrl,
      title: String(title || '').trim() || '新书签',
      icon: resolvedIcon,
      createdAt: new Date().toISOString()
    };

    const next = [...latest, newBookmark];
    saveBookmarks(next);
    return { added: true, bookmark: newBookmark, bookmarks: next };
  });
}

export async function removeBookmarkFromStore(bookmarkId) {
  const targetId = String(bookmarkId);
  return withBookmarkLock(async () => {
    const read = readBookmarksStrict();
    if (!read.ok) {
      return { removed: false, bookmarks: [], reason: 'corrupted_storage', error: read.error };
    }
    const next = read.bookmarks.filter((b) => String(b.id) !== targetId);
    saveBookmarks(next);
    return { removed: true, bookmarks: next };
  });
}

export async function updateBookmarkInStore(bookmarkId, { url, title, icon, isCustomIcon = false } = {}) {
  return withBookmarkLock(async () => {
    const read = readBookmarksStrict();
    if (!read.ok) {
      return { updated: false, bookmarks: [], reason: 'corrupted_storage', error: read.error };
    }

    const latest = read.bookmarks;
    const index = latest.findIndex((b) => String(b.id) === String(bookmarkId));
    if (index === -1) {
      return { updated: false, bookmarks: latest, reason: 'not_found' };
    }

    const existing = latest[index];
    let nextUrl = existing.url;
    if (url !== undefined && url !== null) {
      nextUrl = normalizeBookmarkUrl(url);
      if (!nextUrl) {
        return { updated: false, bookmarks: latest, reason: 'empty_url' };
      }
    }

    const urlChanged = nextUrl !== existing.url;
    let resolvedIcon;
    if (isCustomIcon && icon && String(icon).trim()) {
      resolvedIcon = icon;
    } else if (urlChanged || !isCustomIcon) {
      // URL 变更或未声明自定义图标时，按最终 URL 重新计算真实 favicon
      resolvedIcon = getWebsiteIcon(nextUrl);
    } else {
      resolvedIcon = existing.icon || getWebsiteIcon(nextUrl);
    }

    const updatedItem = {
      ...existing,
      url: nextUrl,
      title: title !== undefined ? (String(title).trim() || existing.title) : existing.title,
      icon: resolvedIcon
    };

    const next = latest.map((item, i) => (i === index ? updatedItem : item));
    saveBookmarks(next);
    return { updated: true, bookmark: updatedItem, bookmarks: next };
  });
}

export async function reorderBookmarksInStore(fromIndex, toIndex, expectedId) {
  return withBookmarkLock(async () => {
    const read = readBookmarksStrict();
    if (!read.ok) {
      return { reordered: false, bookmarks: [], reason: 'corrupted_storage', error: read.error };
    }

    const latest = read.bookmarks;
    const isValidIndex = (value) => Number.isInteger(value) && value >= 0 && value < latest.length;
    if (!isValidIndex(fromIndex) || !isValidIndex(toIndex)) {
      return { reordered: false, bookmarks: latest, reason: 'invalid_index' };
    }
    // 等待跨页锁时列表可能已改变，不能误移同位置的另一条书签。
    if (expectedId !== undefined && String(latest[fromIndex].id) !== String(expectedId)) {
      return { reordered: false, bookmarks: latest, reason: 'stale_index' };
    }
    if (fromIndex === toIndex) {
      return { reordered: true, bookmarks: latest };
    }

    const next = [...latest];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    saveBookmarks(next);
    return { reordered: true, bookmarks: next };
  });
}
