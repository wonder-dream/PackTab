import { APP_CONFIG } from './appConfig.js';
import {
  BOOKMARKS_KEY,
  MAX_BOOKMARKS,
  getWebsiteIcon,
  readBookmarksStrict,
  normalizeBookmarkUrl,
  withBookmarkLock
} from './bookmarkStore.js';
import { MAX_TODOS, TODOS_KEY, readTodosStrict, withTodoLock } from './todoStore.js';
import {
  MAX_SEARCH_HISTORY,
  SEARCH_HISTORY_KEY,
  readSearchHistoryStrict,
  withSearchHistoryLock
} from './searchHistoryStore.js';

export const BACKUP_SCHEMA_VERSION = 1;

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function exportUserBackup({ includeCustomBg = true } = {}) {
  const bookmarks = readBookmarksStrict();
  if (!bookmarks.ok) throw new Error('书签数据已损坏，请修复后再导出');
  const todos = readTodosStrict();
  if (!todos.ok) throw new Error('待办数据已损坏，请修复后再导出');
  const history = readSearchHistoryStrict();
  if (!history.ok) throw new Error('搜索历史数据已损坏，请修复后再导出');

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
    bookmarks: bookmarks.bookmarks,
    todos: todos.todos,
    searchHistory: history.history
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

  try {
    const { writes, summary } = prepareImport(data);
    // 固定加锁顺序，快照、写入和回滚均在同一临界区内完成。
    return await withBookmarkLock(() => withTodoLock(() => withSearchHistoryLock(() =>
      commitImport(writes, summary)
    )));
  } catch (error) {
    return { ok: false, error: `恢复失败，未写入数据: ${error.message}` };
  }
}

function prepareImport(data) {
  const writes = new Map();
  const allowedSettings = new Set(APP_CONFIG.RESETTABLE_SETTING_KEYS);
  for (const [key, value] of Object.entries(data.settings ?? {})) {
    if (!allowedSettings.has(key)) continue;
    if (value === null || value === undefined || typeof value === 'object') continue;
    writes.set(key, String(value));
  }
  const summary = { settingsCount: writes.size, bookmarksCount: 0, todosCount: 0, searchHistoryCount: 0 };
  if (typeof data.currentProject === 'string') {
    writes.set(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT, data.currentProject);
  }
  if (Array.isArray(data.bookmarks)) {
    const bookmarks = normalizeImportedBookmarks(data.bookmarks);
    writes.set(BOOKMARKS_KEY, JSON.stringify(bookmarks));
    summary.bookmarksCount = bookmarks.length;
  }
  if (Array.isArray(data.todos)) {
    const todos = normalizeImportedTodos(data.todos);
    writes.set(TODOS_KEY, JSON.stringify(todos));
    summary.todosCount = todos.length;
  }
  if (Array.isArray(data.searchHistory)) {
    const history = data.searchHistory
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, MAX_SEARCH_HISTORY);
    writes.set(SEARCH_HISTORY_KEY, JSON.stringify(history));
    summary.searchHistoryCount = history.length;
  }
  return { writes, summary };
}

function commitImport(writes, summary) {
  const snapshot = new Map();
  for (const key of writes.keys()) snapshot.set(key, localStorage.getItem(key));

  const written = [];
  try {
    for (const [key, value] of writes) {
      localStorage.setItem(key, value);
      written.push(key);
    }
    return { ok: true, summary };
  } catch (error) {
    // 逆序撤销成功的写入，依次回到此前未超出配额的状态。
    const failed = [];
    for (const key of written.reverse()) {
      const original = snapshot.get(key);
      try {
        if (original === null) localStorage.removeItem(key);
        else localStorage.setItem(key, original);
      } catch (_) {
        failed.push(key);
      }
    }
    const reason = error.name === 'QuotaExceededError' ? '本地存储空间不足' : error.message;
    if (failed.length) {
      return { ok: false, error: `恢复失败，部分数据未能回滚（${failed.join('、')}）: ${reason}` };
    }
    return { ok: false, error: `恢复失败，已回滚原始数据: ${reason}` };
  }
}
