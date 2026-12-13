import { APP_CONFIG } from './appConfig.js';

export const SEARCH_HISTORY_KEY = APP_CONFIG.STORAGE_KEYS.SEARCH_HISTORY || 'searchHistory';
export const SEARCH_HISTORY_LOCK_NAME = 'packtab-search-history';
export const MAX_SEARCH_HISTORY = 8;

let fallbackLockQueue = Promise.resolve();

export async function withSearchHistoryLock(task) {
  if (typeof navigator !== 'undefined' && navigator?.locks?.request) {
    return navigator.locks.request(SEARCH_HISTORY_LOCK_NAME, { mode: 'exclusive' }, task);
  }
  const run = fallbackLockQueue.then(task, task);
  fallbackLockQueue = run.then(() => undefined, () => undefined);
  return run;
}

export function readSearchHistoryStrict() {
  const savedStr = localStorage.getItem(SEARCH_HISTORY_KEY);
  if (savedStr === null || savedStr === '') return { ok: true, history: [] };
  try {
    const parsed = JSON.parse(savedStr);
    if (!Array.isArray(parsed)) throw new Error('搜索历史存储格式非数组');
    const history = parsed
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, MAX_SEARCH_HISTORY);
    return { ok: true, history };
  } catch (error) {
    return { ok: false, history: [], error };
  }
}

export function loadSearchHistory() {
  const read = readSearchHistoryStrict();
  return read.ok ? read.history : [];
}

export function addSearchHistory(query) {
  const read = readSearchHistoryStrict();
  if (!read.ok) return [];
  const current = read.history;
  const trimmed = String(query || '').trim();
  if (!trimmed) return current;

  // 去重并置顶（忽略首尾空格），最多保留 MAX_SEARCH_HISTORY 条
  const next = [trimmed, ...current.filter((item) => item !== trimmed)]
    .slice(0, MAX_SEARCH_HISTORY);
  localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function removeSearchHistoryItem(query) {
  const read = readSearchHistoryStrict();
  if (!read.ok) return [];
  const target = String(query || '').trim();
  const next = read.history.filter((item) => item !== target);
  localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function clearSearchHistory() {
  if (!readSearchHistoryStrict().ok) return [];
  localStorage.removeItem(SEARCH_HISTORY_KEY);
  return [];
}
