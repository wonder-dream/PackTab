import { APP_CONFIG } from './appConfig.js';

export const SEARCH_HISTORY_KEY = APP_CONFIG.STORAGE_KEYS.SEARCH_HISTORY || 'searchHistory';
export const MAX_SEARCH_HISTORY = 8;

export function loadSearchHistory() {
  const savedStr = localStorage.getItem(SEARCH_HISTORY_KEY);
  if (savedStr === null || savedStr === '') return [];
  try {
    const parsed = JSON.parse(savedStr);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, MAX_SEARCH_HISTORY);
  } catch (_) {
    // 损坏 JSON 兜底：返回空列表，不抛出异常
    return [];
  }
}

export function addSearchHistory(query) {
  const current = loadSearchHistory();
  const trimmed = String(query || '').trim();
  if (!trimmed) return current;

  // 去重并置顶（忽略首尾空格），最多保留 MAX_SEARCH_HISTORY 条
  const next = [trimmed, ...current.filter((item) => item !== trimmed)]
    .slice(0, MAX_SEARCH_HISTORY);
  localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function removeSearchHistoryItem(query) {
  const target = String(query || '').trim();
  const next = loadSearchHistory().filter((item) => item !== target);
  localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function clearSearchHistory() {
  localStorage.removeItem(SEARCH_HISTORY_KEY);
  return [];
}
