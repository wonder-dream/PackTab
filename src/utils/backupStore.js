import { APP_CONFIG } from './appConfig.js';
import {
  MAX_BOOKMARKS,
  getWebsiteIcon,
  loadBookmarks,
  normalizeBookmarkUrl,
  saveBookmarks,
  withBookmarkLock
} from './bookmarkStore.js';
import { MAX_TODOS, loadTodos, saveTodos, withTodoLock } from './todoStore.js';
import {
  MAX_SEARCH_HISTORY,
  SEARCH_HISTORY_KEY,
  loadSearchHistory
} from './searchHistoryStore.js';

export const BACKUP_SCHEMA_VERSION = 1;

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function exportUserBackup({ includeCustomBg = true } = {}) {
  const settings = {};
  for (const key of APP_CONFIG.RESETTABLE_SETTING_KEYS) {
    if (!includeCustomBg && key === APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL) continue;
    const value = localStorage.getItem(key);
    if (value !== null) settings[key] = value;
  }

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: APP_CONFIG.VERSION,
    exportedAt: new Date().toISOString(),
    settings,
    currentProject: localStorage.getItem(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT),
    bookmarks: loadBookmarks(),
    todos: loadTodos(),
    searchHistory: loadSearchHistory()
  };
}

function normalizeImportedBookmarks(bookmarks) {
  const usedIds = new Set();
  let fallbackId = Date.now();
  return bookmarks.slice(0, MAX_BOOKMARKS).map((item) => {
    const url = normalizeBookmarkUrl(item.url);
    let id = (typeof item.id === 'number' || typeof item.id === 'string') ? item.id : null;
    if (id === null || usedIds.has(String(id))) {
      fallbackId += 1;
      id = fallbackId;
    }
    usedIds.add(String(id));
    return {
      id,
      url,
      title: String(item.title || '').trim() || url,
      icon: item.icon && String(item.icon).trim() ? item.icon : getWebsiteIcon(url),
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString()
    };
  });
}

function normalizeImportedTodos(todos) {
  const usedIds = new Set();
  let fallbackId = Date.now();
  return todos.slice(0, MAX_TODOS).map((item) => {
    let id = (typeof item.id === 'number' || typeof item.id === 'string') ? item.id : null;
    if (id === null || usedIds.has(String(id))) {
      fallbackId += 1;
      id = fallbackId;
    }
    usedIds.add(String(id));
    const completed = Boolean(item.completed);
    return {
      id,
      text: String(item.text || '').trim(),
      completed,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      completedAt: completed
        ? (typeof item.completedAt === 'string' ? item.completedAt : new Date().toISOString())
        : null
    };
  });
}

export async function importUserBackup(rawInput) {
  let data = rawInput;
  if (typeof rawInput === 'string') {
    try {
      data = JSON.parse(rawInput);
    } catch (_) {
      return { ok: false, error: '备份内容不是合法的 JSON' };
    }
  }

  if (!isPlainObject(data)) {
    return { ok: false, error: '备份内容必须是对象' };
  }
  if (data.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return { ok: false, error: `不支持的备份版本: ${data.schemaVersion}` };
  }
  if (data.settings !== undefined && !isPlainObject(data.settings)) {
    return { ok: false, error: 'settings 必须是普通对象' };
  }
  if (data.bookmarks !== undefined) {
    if (!Array.isArray(data.bookmarks)) {
      return { ok: false, error: 'bookmarks 必须是数组' };
    }
    for (const item of data.bookmarks) {
      if (!isPlainObject(item) || !normalizeBookmarkUrl(item.url)) {
        return { ok: false, error: 'bookmarks 中存在无效的 url' };
      }
    }
  }
  if (data.todos !== undefined) {
    if (!Array.isArray(data.todos)) {
      return { ok: false, error: 'todos 必须是数组' };
    }
    for (const item of data.todos) {
      if (!isPlainObject(item) || !String(item.text || '').trim()) {
        return { ok: false, error: 'todos 中存在无效的 text' };
      }
    }
  }

  // 校验全部通过后才开始写入，避免半途失败破坏现有数据
  const allowedSettings = new Set(APP_CONFIG.RESETTABLE_SETTING_KEYS);
  let settingsCount = 0;
  if (isPlainObject(data.settings)) {
    for (const [key, value] of Object.entries(data.settings)) {
      if (!allowedSettings.has(key)) continue;
      if (value === null || value === undefined || typeof value === 'object') continue;
      localStorage.setItem(key, String(value));
      settingsCount += 1;
    }
  }

  if (typeof data.currentProject === 'string') {
    localStorage.setItem(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT, data.currentProject);
  }

  let bookmarksCount = 0;
  if (Array.isArray(data.bookmarks)) {
    const normalized = normalizeImportedBookmarks(data.bookmarks);
    await withBookmarkLock(async () => {
      saveBookmarks(normalized);
    });
    bookmarksCount = normalized.length;
  }

  let todosCount = 0;
  if (Array.isArray(data.todos)) {
    const normalized = normalizeImportedTodos(data.todos);
    await withTodoLock(async () => {
      saveTodos(normalized);
    });
    todosCount = normalized.length;
  }

  let searchHistoryCount = 0;
  if (Array.isArray(data.searchHistory)) {
    const normalized = data.searchHistory
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, MAX_SEARCH_HISTORY);
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(normalized));
    searchHistoryCount = normalized.length;
  }

  return {
    ok: true,
    summary: { settingsCount, bookmarksCount, todosCount, searchHistoryCount }
  };
}
