import { describe, it, expect, beforeEach, vi } from 'vitest';
import { APP_CONFIG } from '../src/utils/appConfig.js';
import {
  BOOKMARKS_KEY,
  MAX_BOOKMARKS,
  addBookmarkToStore,
  loadBookmarks,
  updateBookmarkInStore,
  reorderBookmarksInStore,
  getWebsiteIcon
} from '../src/utils/bookmarkStore.js';
import {
  TODOS_KEY,
  MAX_TODOS,
  addTodo,
  toggleTodo,
  removeTodo,
  clearCompletedTodos,
  loadTodos,
  readTodosStrict
} from '../src/utils/todoStore.js';
import {
  SEARCH_HISTORY_KEY,
  MAX_SEARCH_HISTORY,
  readSearchHistoryStrict,
  loadSearchHistory,
  addSearchHistory,
  removeSearchHistoryItem,
  clearSearchHistory
} from '../src/utils/searchHistoryStore.js';
import { exportUserBackup, importUserBackup } from '../src/utils/backupStore.js';

describe('bookmarkStore update & reorder extensions', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('raises MAX_BOOKMARKS to 32', () => {
    expect(MAX_BOOKMARKS).toBe(32);
  });

  it('updates bookmark title while keeping url and favicon', async () => {
    const added = await addBookmarkToStore({ url: 'https://bilibili.com', title: 'B站' });
    const res = await updateBookmarkInStore(added.bookmark.id, { title: ' 哔哩哔哩 ' });

    expect(res.updated).toBe(true);
    expect(res.bookmark.title).toBe('哔哩哔哩');
    expect(res.bookmark.url).toBe('https://bilibili.com');
    expect(res.bookmark.icon).toBe(getWebsiteIcon('https://bilibili.com'));
    expect(loadBookmarks()[0].title).toBe('哔哩哔哩');
  });

  it('normalizes a changed url and recomputes favicon', async () => {
    const added = await addBookmarkToStore({ url: 'https://bilibili.com', title: 'B站' });
    const res = await updateBookmarkInStore(added.bookmark.id, { url: 'github.com' });

    expect(res.updated).toBe(true);
    expect(res.bookmark.url).toBe('https://github.com');
    expect(res.bookmark.icon).toBe(getWebsiteIcon('https://github.com'));
  });

  it('keeps an explicitly custom icon', async () => {
    const added = await addBookmarkToStore({ url: 'https://example.com', title: 'Example' });
    const res = await updateBookmarkInStore(added.bookmark.id, {
      icon: '/custom/icon.png',
      isCustomIcon: true
    });

    expect(res.updated).toBe(true);
    expect(res.bookmark.icon).toBe('/custom/icon.png');
  });

  it('returns not_found for an unknown id', async () => {
    await addBookmarkToStore({ url: 'https://example.com', title: 'Example' });
    const res = await updateBookmarkInStore(999999, { title: 'Nope' });

    expect(res.updated).toBe(false);
    expect(res.reason).toBe('not_found');
    expect(res.bookmarks).toHaveLength(1);
  });

  it('refuses to update when bookmark storage is corrupted', async () => {
    localStorage.setItem(BOOKMARKS_KEY, '{corrupted-json');
    const res = await updateBookmarkInStore(1, { title: 'X' });

    expect(res.updated).toBe(false);
    expect(res.reason).toBe('corrupted_storage');
    expect(localStorage.getItem(BOOKMARKS_KEY)).toBe('{corrupted-json');
  });

  it('reorders bookmarks by index', async () => {
    await addBookmarkToStore({ url: 'https://a.com', title: 'A' });
    await addBookmarkToStore({ url: 'https://b.com', title: 'B' });
    await addBookmarkToStore({ url: 'https://c.com', title: 'C' });

    const res = await reorderBookmarksInStore(0, 2);
    expect(res.reordered).toBe(true);
    expect(res.bookmarks.map((b) => b.title)).toEqual(['B', 'C', 'A']);
    expect(loadBookmarks().map((b) => b.title)).toEqual(['B', 'C', 'A']);

    const same = await reorderBookmarksInStore(1, 1);
    expect(same.reordered).toBe(true);
  });

  it('rejects invalid reorder indexes', async () => {
    await addBookmarkToStore({ url: 'https://a.com', title: 'A' });

    for (const [from, to] of [[-1, 0], [0, 5], [0.5, 0], [0, '1']]) {
      const res = await reorderBookmarksInStore(from, to);
      expect(res.reordered).toBe(false);
      expect(res.reason).toBe('invalid_index');
      expect(res.bookmarks).toHaveLength(1);
    }
  });

  it('refuses to reorder when bookmark storage is corrupted', async () => {
    localStorage.setItem(BOOKMARKS_KEY, '{corrupted-json');
    const res = await reorderBookmarksInStore(0, 1);

    expect(res.reordered).toBe(false);
    expect(res.reason).toBe('corrupted_storage');
    expect(localStorage.getItem(BOOKMARKS_KEY)).toBe('{corrupted-json');
  });
});

describe('todoStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('adds trimmed todos with the newest first', async () => {
    const first = await addTodo('  写文档  ');
    const second = await addTodo('运行测试');

    expect(first.added).toBe(true);
    expect(second.added).toBe(true);
    expect(second.todos).toHaveLength(2);
    expect(second.todos[0].text).toBe('运行测试');
    expect(second.todos[1].text).toBe('写文档');
    expect(loadTodos()[0].text).toBe('运行测试');
  });

  it('rejects empty todo text', async () => {
    const res = await addTodo('   ');
    expect(res.added).toBe(false);
    expect(res.reason).toBe('empty_text');
  });

  it('toggles completion and tracks completedAt', async () => {
    const added = await addTodo('任务');
    const id = added.todo.id;

    const done = await toggleTodo(id);
    expect(done.updated).toBe(true);
    expect(done.todo.completed).toBe(true);
    expect(typeof done.todo.completedAt).toBe('string');

    const undone = await toggleTodo(id);
    expect(undone.todo.completed).toBe(false);
    expect(undone.todo.completedAt).toBeNull();

    const missing = await toggleTodo('missing-id');
    expect(missing.updated).toBe(false);
    expect(missing.reason).toBe('not_found');
  });

  it('removes a todo by id', async () => {
    const added = await addTodo('待删除');
    const res = await removeTodo(added.todo.id);

    expect(res.removed).toBe(true);
    expect(res.todos).toHaveLength(0);
    expect(loadTodos()).toHaveLength(0);
  });

  it('clears only completed todos', async () => {
    const a = await addTodo('A');
    await addTodo('B');
    await addTodo('C');
    await toggleTodo(a.todo.id);

    const res = await clearCompletedTodos();
    expect(res.cleared).toBe(1);
    expect(res.todos.map((t) => t.text).sort()).toEqual(['B', 'C']);
    expect(loadTodos()).toHaveLength(2);
  });

  it('serializes concurrent adds without data loss', async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => addTodo(`并发 ${i}`))
    );
    expect(results.every((r) => r.added)).toBe(true);
    const texts = loadTodos().map((t) => t.text);
    expect(texts).toHaveLength(6);
    expect(new Set(texts).size).toBe(6);
  });

  it('enforces the MAX_TODOS limit', async () => {
    const full = Array.from({ length: MAX_TODOS }, (_, i) => ({
      id: i + 1,
      text: `任务 ${i + 1}`,
      completed: false,
      createdAt: new Date().toISOString()
    }));
    localStorage.setItem(TODOS_KEY, JSON.stringify(full));

    const res = await addTodo('超额任务');
    expect(res.added).toBe(false);
    expect(res.reason).toBe('limit_reached');
    expect(loadTodos()).toHaveLength(MAX_TODOS);
  });

  it('refuses to overwrite corrupted todo JSON', async () => {
    localStorage.setItem(TODOS_KEY, '{corrupted-json');

    expect(readTodosStrict().ok).toBe(false);
    expect(loadTodos()).toEqual([]);

    const res = await addTodo('新任务');
    expect(res.added).toBe(false);
    expect(res.reason).toBe('corrupted_storage');
    expect(localStorage.getItem(TODOS_KEY)).toBe('{corrupted-json');

    const clearRes = await clearCompletedTodos();
    expect(clearRes.reason).toBe('corrupted_storage');
    expect(localStorage.getItem(TODOS_KEY)).toBe('{corrupted-json');
  });
});

describe('searchHistoryStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('deduplicates and moves the latest query to the top', () => {
    addSearchHistory('vue');
    addSearchHistory('vitest');
    const list = addSearchHistory('vue');

    expect(list).toEqual(['vue', 'vitest']);
    expect(loadSearchHistory()).toEqual(['vue', 'vitest']);
  });

  it('trims queries before deduplicating', () => {
    addSearchHistory('  hello  ');
    const list = addSearchHistory('hello');

    expect(list).toEqual(['hello']);
  });

  it('ignores empty queries', () => {
    expect(addSearchHistory('   ')).toEqual([]);
    expect(loadSearchHistory()).toEqual([]);
  });

  it('truncates to MAX_SEARCH_HISTORY entries', () => {
    for (let i = 1; i <= 10; i++) addSearchHistory(`query-${i}`);

    const list = loadSearchHistory();
    expect(list).toHaveLength(MAX_SEARCH_HISTORY);
    expect(list[0]).toBe('query-10');
    expect(list[list.length - 1]).toBe('query-3');
  });

  it('removes a single history item', () => {
    addSearchHistory('a');
    addSearchHistory('b');
    const list = removeSearchHistoryItem('a');

    expect(list).toEqual(['b']);
    expect(loadSearchHistory()).toEqual(['b']);
  });

  it('clears the whole history', () => {
    addSearchHistory('a');
    expect(clearSearchHistory()).toEqual([]);
    expect(loadSearchHistory()).toEqual([]);
    expect(localStorage.getItem(SEARCH_HISTORY_KEY)).toBeNull();
  });

  it.each(['{corrupted-json', '{}'])('preserves invalid history: %s', (raw) => {
    localStorage.setItem(SEARCH_HISTORY_KEY, raw);
    expect(readSearchHistoryStrict().ok).toBe(false);
    expect(loadSearchHistory()).toEqual([]);
    expect(addSearchHistory('new')).toEqual([]);
    expect(localStorage.getItem(SEARCH_HISTORY_KEY)).toBe(raw);
    expect(removeSearchHistoryItem('old')).toEqual([]);
    expect(localStorage.getItem(SEARCH_HISTORY_KEY)).toBe(raw);
    expect(clearSearchHistory()).toEqual([]);
    expect(localStorage.getItem(SEARCH_HISTORY_KEY)).toBe(raw);
  });
});

describe('backupStore export / import', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('round-trips settings, project, bookmarks, todos and search history', async () => {
    localStorage.setItem('defaultSearchEngine', 'baidu');
    localStorage.setItem('customBgUrl', 'https://example.com/bg.png');
    localStorage.setItem('userName', '指挥官');
    localStorage.setItem(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT, 'imas');

    await addBookmarkToStore({ url: 'https://github.com', title: 'GitHub' });
    await addBookmarkToStore({ url: 'https://bilibili.com', title: 'B站' });
    const todoA = await addTodo('写文档');
    await addTodo('运行测试');
    await toggleTodo(todoA.todo.id);
    addSearchHistory('vue');
    addSearchHistory('vitest');

    const backup = exportUserBackup();
    expect(backup.schemaVersion).toBe(1);
    expect(backup.appVersion).toBe(APP_CONFIG.VERSION);
    expect(typeof backup.exportedAt).toBe('string');
    expect(backup.bookmarks).toHaveLength(2);
    expect(backup.todos).toHaveLength(2);
    expect(backup.searchHistory).toEqual(['vitest', 'vue']);
    expect(backup.currentProject).toBe('imas');

    localStorage.clear();
    const result = await importUserBackup(JSON.stringify(backup));

    expect(result.ok).toBe(true);
    expect(result.summary).toEqual({
      settingsCount: 3,
      bookmarksCount: 2,
      todosCount: 2,
      searchHistoryCount: 2
    });
    expect(localStorage.getItem('defaultSearchEngine')).toBe('baidu');
    expect(localStorage.getItem('customBgUrl')).toBe('https://example.com/bg.png');
    expect(localStorage.getItem('userName')).toBe('指挥官');
    expect(localStorage.getItem(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT)).toBe('imas');
    expect(loadBookmarks()).toHaveLength(2);
    expect(loadTodos()).toHaveLength(2);
    expect(loadTodos().filter((t) => t.completed)).toHaveLength(1);
    expect(loadSearchHistory()).toEqual(['vitest', 'vue']);
  });

  it.each([
    [BOOKMARKS_KEY, /书签.*损坏/],
    [TODOS_KEY, /待办.*损坏/],
    [SEARCH_HISTORY_KEY, /搜索历史.*损坏/]
  ])('refuses to export corrupted %s', (key, message) => {
    localStorage.setItem(key, '{broken');
    expect(() => exportUserBackup()).toThrow(message);
    expect(localStorage.getItem(key)).toBe('{broken');
  });

  it('rolls back settings, project and raw data after a late QuotaExceededError', async () => {
    const store = localStorage;
    const projectKey = APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT;
    const original = new Map([
      ['userName', '原名'],
      ['defaultSearchEngine', null],
      [projectKey, 'old'],
      [BOOKMARKS_KEY, '[ { "url": "https://old.com" } ]'],
      [TODOS_KEY, '[{"text":"原任务"}]'],
      [SEARCH_HISTORY_KEY, '["old"]']
    ]);
    for (const [key, value] of original) {
      if (value !== null) store.setItem(key, value);
    }
    const written = [];
    vi.stubGlobal('localStorage', {
      getItem: store.getItem.bind(store),
      removeItem: store.removeItem.bind(store),
      setItem(key, value) {
        if (key === SEARCH_HISTORY_KEY && value !== original.get(key)) {
          throw new DOMException('quota exceeded', 'QuotaExceededError');
        }
        store.setItem(key, value);
        written.push(key);
      }
    });
    try {
      const result = await importUserBackup({
        schemaVersion: 1,
        settings: { userName: '新名', defaultSearchEngine: 'baidu' },
        currentProject: 'new', bookmarks: [], todos: [], searchHistory: ['new']
      });
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/^恢复失败，已回滚原始数据: /);
      expect(written).toEqual(expect.arrayContaining(['userName', projectKey, BOOKMARKS_KEY, TODOS_KEY]));
      for (const [key, value] of original) expect(store.getItem(key)).toBe(value);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('can exclude the custom background from export', () => {
    localStorage.setItem('customBgUrl', 'https://example.com/bg.png');
    localStorage.setItem('userName', 'X');

    const backup = exportUserBackup({ includeCustomBg: false });
    expect(backup.settings.customBgUrl).toBeUndefined();
    expect(backup.settings.userName).toBe('X');
  });

  it('only imports settings keys from the resettable whitelist', async () => {
    const result = await importUserBackup({
      schemaVersion: 1,
      settings: { userName: '新名字', evilKey: 'injected' }
    });

    expect(result.ok).toBe(true);
    expect(result.summary.settingsCount).toBe(1);
    expect(localStorage.getItem('userName')).toBe('新名字');
    expect(localStorage.getItem('evilKey')).toBeNull();
  });

  it('rejects invalid JSON without touching existing data', async () => {
    await addBookmarkToStore({ url: 'https://example.com', title: 'Existing' });

    const result = await importUserBackup('{not-json');
    expect(result.ok).toBe(false);
    expect(loadBookmarks()).toHaveLength(1);
  });

  it('rejects an unsupported schemaVersion without writing settings', async () => {
    const result = await importUserBackup({ schemaVersion: 2, settings: { userName: 'X' } });

    expect(result.ok).toBe(false);
    expect(localStorage.getItem('userName')).toBeNull();
  });

  it('rejects invalid bookmarks before applying any changes', async () => {
    const result = await importUserBackup({
      schemaVersion: 1,
      settings: { userName: 'X' },
      bookmarks: [{ title: '缺少 url' }]
    });

    expect(result.ok).toBe(false);
    expect(localStorage.getItem('userName')).toBeNull();
  });

  it('rejects invalid todos before applying any changes', async () => {
    const result = await importUserBackup({
      schemaVersion: 1,
      todos: [{ id: 1, text: '   ' }]
    });

    expect(result.ok).toBe(false);
    expect(loadTodos()).toEqual([]);
  });
});
