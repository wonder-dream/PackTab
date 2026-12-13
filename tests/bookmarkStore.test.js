import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  BOOKMARKS_KEY,
  BOOKMARKS_LOCK_NAME,
  MAX_BOOKMARKS,
  loadBookmarks,
  addBookmarkToStore,
  removeBookmarkFromStore,
  getWebsiteIcon,
  normalizeBookmarkUrl
} from '../src/utils/bookmarkStore.js';

describe('bookmarkStore concurrency, Web Locks & data safety (B-01, C-01, C-02)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('serializes concurrent multi-tab adds and deletes without data loss (B-01)', async () => {
    // 模拟两个标签页并发新增，确保通过互斥锁串行化后两条数据都保留
    const [resA, resB] = await Promise.all([
      addBookmarkToStore({ url: 'bilibili.com', title: 'B站' }),
      addBookmarkToStore({ url: 'https://github.com', title: 'GitHub' })
    ]);

    expect(resA.added).toBe(true);
    expect(resB.added).toBe(true);

    const finalList = loadBookmarks();
    expect(finalList).toHaveLength(2);
    expect(finalList.map(b => b.title).sort()).toEqual(['B站', 'GitHub']);

    // 模拟并发删除第一条并新增第三条
    const deleteId = finalList[0].id;
    const [delRes, addRes] = await Promise.all([
      removeBookmarkFromStore(deleteId),
      addBookmarkToStore({ url: 'https://google.com', title: 'Google' })
    ]);
    expect(delRes.removed).toBe(true);
    expect(addRes.added).toBe(true);

    const afterMixed = loadBookmarks();
    expect(afterMixed).toHaveLength(2);
    expect(afterMixed.some(b => b.id === deleteId)).toBe(false);
    expect(afterMixed.some(b => b.title === 'Google')).toBe(true);
  });

  it('uses navigator.locks exclusive lock when available (B-01)', async () => {
    const requestMock = vi.fn(async (_name, _opts, cb) => cb());
    const origLocks = navigator.locks;
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: requestMock }
    });

    try {
      const res = await addBookmarkToStore({ url: 'https://example.com', title: 'Example' });
      expect(res.added).toBe(true);
      expect(requestMock).toHaveBeenCalledWith(
        BOOKMARKS_LOCK_NAME,
        { mode: 'exclusive' },
        expect.any(Function)
      );
    } finally {
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: origLocks
      });
    }
  });

  it('enforces max 15 bookmarks even under concurrent adds at 14 items (B-01)', async () => {
    for (let i = 1; i <= MAX_BOOKMARKS - 1; i++) {
      const res = await addBookmarkToStore({ url: `https://site${i}.example.com`, title: `Site ${i}` });
      expect(res.added).toBe(true);
    }

    const [r1, r2] = await Promise.all([
      addBookmarkToStore({ url: 'https://site15.example.com', title: 'Site 15' }),
      addBookmarkToStore({ url: 'https://site16.example.com', title: 'Site 16' })
    ]);

    expect([r1.added, r2.added].filter(Boolean)).toHaveLength(1);
    expect([r1.reason, r2.reason]).toContain('limit_reached');
    expect(loadBookmarks()).toHaveLength(MAX_BOOKMARKS);
  });

  it('recomputes favicon from final URL on fast save unless explicitly custom (C-01)', async () => {
    // 即使传入默认占位图标，非自定义模式下也会按最终 URL 计算真实 favicon
    const autoRes = await addBookmarkToStore({
      url: 'https://bilibili.com',
      title: 'B站',
      icon: '/utils/collect.png'
    });
    expect(autoRes.bookmark.icon).toBe('https://www.google.com/s2/favicons?domain=bilibili.com&sz=32');

    // 显式自定义图标则保留
    const customRes = await addBookmarkToStore({
      url: 'https://github.com',
      title: 'GitHub',
      icon: '/custom/gh.png',
      isCustomIcon: true
    });
    expect(customRes.bookmark.icon).toBe('/custom/gh.png');
  });

  it('refuses to overwrite corrupted bookmark JSON storage (C-02)', async () => {
    localStorage.setItem(BOOKMARKS_KEY, '{corrupted-json');

    const addRes = await addBookmarkToStore({ url: 'https://example.com', title: 'Test' });
    expect(addRes.added).toBe(false);
    expect(addRes.reason).toBe('corrupted_storage');
    // 原始损坏内容未被静默清空覆盖
    expect(localStorage.getItem(BOOKMARKS_KEY)).toBe('{corrupted-json');

    const delRes = await removeBookmarkFromStore(1);
    expect(delRes.removed).toBe(false);
    expect(delRes.reason).toBe('corrupted_storage');
    expect(localStorage.getItem(BOOKMARKS_KEY)).toBe('{corrupted-json');
  });

  it('normalizes URLs and falls back safely for invalid icons', () => {
    expect(normalizeBookmarkUrl('example.com')).toBe('https://example.com');
    expect(getWebsiteIcon('https://github.com/wxt-dev/wxt')).toBe('https://www.google.com/s2/favicons?domain=github.com&sz=32');
    expect(getWebsiteIcon('not valid url')).toBe('/utils/collect.png');
  });
});
