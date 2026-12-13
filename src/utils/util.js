import { APP_CONFIG } from './appConfig.js';
import { getAppPackRegistry } from '../packs/builtinPacks';

// 通用 UI/数据工具函数

export function normalizeProject(project) {
  const registry = getAppPackRegistry();
  return (registry.getPackById(project) ?? registry.getDefaultPack())?.id
    ?? APP_CONFIG.DEFAULTS.CURRENT_PROJECT
    ?? '';
}

export function asMember(theme) {
  if (!theme) {
    return { name: '', memberName: '', color: '', link: '', twitter: '' };
  }
  return {
    name: theme.id ?? '',
    memberName: theme.displayName ?? theme.id ?? '',
    color: String(theme.color ?? '').replace(/^#/, ''),
    link: theme.link ?? '',
    twitter: theme.feedKey ?? ''
  };
}

export function getProjectMembers(project) {
  const pack = getAppPackRegistry().getPackById(normalizeProject(project));
  return pack?.themes?.map(asMember) ?? [];
}

export function getDefaultMemberByProject(project) {
  return getAppPackRegistry().getDefaultTheme(normalizeProject(project))?.id;
}

export function parseBooleanSetting(value, defaultValue) {
  if (value === null || value === undefined) {
    return defaultValue;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    if (value === 'true') return true;
    if (value === 'false') return false;
  }
  return defaultValue;
}

// 将十六进制颜色转换为 { r, g, b }
export function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string') return { r: 0, g: 0, b: 0 };
  const cleaned = hex.replace(/^#/, '');
  if (cleaned.length < 6) return { r: 0, g: 0, b: 0 };
  const r = parseInt(cleaned.substring(0, 2), 16);
  const g = parseInt(cleaned.substring(2, 4), 16);
  const b = parseInt(cleaned.substring(4, 6), 16);
  return {
    r: Number.isNaN(r) ? 0 : r,
    g: Number.isNaN(g) ? 0 : g,
    b: Number.isNaN(b) ? 0 : b
  };
}

// 生成 rgba 字符串
export function toRgba(rgb, alpha) {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function findMember(project, lookup) {
  const registry = getAppPackRegistry();
  const ids = project ? [normalizeProject(project)] : registry.getAllPacks().map(pack => pack.id);
  for (const id of ids) {
    const theme = lookup(registry, id);
    if (theme) return asMember(theme);
  }
}

// 通过内部名获取成员（支持指定企划，未指定时跨企划兜底）
export function getMemberByName(name, project) {
  if (!name) return undefined;
  return findMember(project, (registry, id) => registry.getTheme(id, name));
}

// 通过 twitter 账号获取成员（支持指定企划，未指定时跨企划兜底）
export function getMemberByTwitter(twitter, project) {
  const t = String(twitter || '').toLowerCase();
  if (!t) return undefined;
  return findMember(project, (registry, id) => registry.getThemeByFeedKey(id, t));
}

// 获取成员显示名称
export function getMemberDisplayName(memberName, project) {
  const member = getMemberByName(memberName, project);
  return member ? member.memberName : memberName;
}

// 格式化日期时间
export function formatDate(dateStr) {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return String(dateStr || '');
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 处理推文文本链接和标签（转义 HTML 特殊字符，仅放行 http/https 协议）
export function convertLinks(text) {
  if (!text) return '';

  // 移除引用推文链接
  const quoteLinkRegex = /(?:(?:https?:\/\/)?)(?:x\.com|twitter\.com|(?:[a-zA-Z0-9-]+\.)*nitter[^\s/]*|(?:[a-zA-Z0-9-]+\.)*kuuro\.net)\/[A-Za-z0-9_]+\/status\/\d+[^\s]*/gi;
  const withoutQuoteLinks = String(text).replace(quoteLinkRegex, '');

  // 转义 HTML 并处理换行
  let processedText = escapeHtml(withoutQuoteLinks)
    .replace(/\n/g, '<br/>')
    .trim();

  // 高亮普通链接（仅允许 http/https，且不包含引号等已转义实体边界）
  processedText = processedText.replace(/(https?:\/\/[a-zA-Z0-9\-._~:/?#[\]@!$&()*+,;=%]+)/g, (match, url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color: #409EFF;">${url}</a>`;
  });

  // 高亮话题标签
  processedText = processedText.replace(/#([a-zA-Z0-9_\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]+)(?![^<]*<\/a>)/g, (match, hashtag) => {
    const encodedTag = encodeURIComponent(hashtag);
    return `<a href="https://x.com/search?q=%23${encodedTag}" target="_blank" rel="noopener noreferrer" style="color: #409EFF;">#${hashtag}</a>`;
  });

  return processedText;
}

// 获取图片URL（处理Nitter图片映射）
export function getImageUrl(url) {
  if (!url || typeof url !== 'string') return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return url;
    }

    const host = parsed.hostname.toLowerCase();
    const isNitterHost = host.includes('nitter') || host === 'nt.kuuro.net';
    if (!isNitterHost || !parsed.pathname.startsWith('/pic/')) {
      return url;
    }

    const rawPicPath = parsed.pathname.slice('/pic/'.length);
    const decodedPath = decodeURIComponent(rawPicPath).replace(/^\/+/, '');
    const combinedQuery = parsed.search ? parsed.search.slice(1) : '';

    // media/<filename> → pbs.twimg.com/media/<filename>
    if (decodedPath.startsWith('media/')) {
      return combinedQuery
        ? `https://pbs.twimg.com/${decodedPath}?${combinedQuery}`
        : `https://pbs.twimg.com/${decodedPath}`;
    }

    // card_img/<id>/<rest>?format=jpg&name=800x419 → pbs.twimg.com/card_img/<id>/<rest>?format=jpg&name=orig
    if (decodedPath.startsWith('card_img/')) {
      const [p, embeddedQuery = ''] = decodedPath.split('?');
      const sp = new URLSearchParams(embeddedQuery || combinedQuery);
      if (sp.has('name')) sp.set('name', 'orig');
      const qs = sp.toString();
      return qs ? `https://pbs.twimg.com/${p}?${qs}` : `https://pbs.twimg.com/${p}`;
    }

    // amplify_video_thumb/... → pbs.twimg.com/amplify_video_thumb/...
    if (decodedPath.startsWith('amplify_video_thumb/')) {
      return combinedQuery
        ? `https://pbs.twimg.com/${decodedPath}?${combinedQuery}`
        : `https://pbs.twimg.com/${decodedPath}`;
    }

    // img/<...> → pbs 也可以直连
    if (decodedPath.startsWith('img/')) {
      return combinedQuery
        ? `https://pbs.twimg.com/${decodedPath}?${combinedQuery}`
        : `https://pbs.twimg.com/${decodedPath}`;
    }
  } catch (_) {
    // 非法 URL 原样返回
  }
  return url;
}

// 判断是否为card_img格式的图片URL
export function isCardImgUrl(url) {
  return Boolean(url && typeof url === 'string' && url.includes('nitter.kuuro.net/pic/card_img'));
}

// 存储工具函数
export const storage = {
  get(key) {
    const value = localStorage.getItem(key);
    if (value === null) return null;
    try {
      return JSON.parse(value);
    } catch {
      return value; // 如果不是JSON，返回原始字符串
    }
  },

  // 显式按字符串读取（专用于推文雪花 ID 等禁止被 JSON.parse 转为 Number 的字段）
  getString(key) {
    const value = localStorage.getItem(key);
    if (value === null) return null;
    try {
      const parsed = JSON.parse(value);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // 原始字符串直接返回
    }
    return String(value);
  },

  set(key, value) {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
      return;
    }
    if (typeof value === 'object') {
      localStorage.setItem(key, JSON.stringify(value));
    } else {
      localStorage.setItem(key, String(value));
    }
  },

  setString(key, value) {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, String(value));
  },

  remove(key) {
    localStorage.removeItem(key);
  },

  // 按白名单清除设置键，保护书签、已读记录、图库配置等用户数据
  removeKeys(keys = APP_CONFIG.RESETTABLE_SETTING_KEYS) {
    if (!Array.isArray(keys)) return;
    keys.forEach((key) => localStorage.removeItem(key));
  },

  clear() {
    localStorage.clear();
  }
};

// 通知工具函数：统一 chrome.storage.local 与扩展消息协议
export function notifyNewTab(type, data = {}) {
  const payload = { ...data, timestamp: Date.now() };
  const storageKey = String(type || '').toLowerCase();

  // Chrome storage 通知（扩展页面跨上下文主通道）
  if (typeof chrome !== 'undefined' && chrome?.storage?.local) {
    try {
      const result = chrome.storage.local.set({ [storageKey]: payload });
      if (result && typeof result.catch === 'function') {
        result.catch((error) => console.debug('Chrome storage 更新失败:', error));
      }
    } catch (error) {
      console.debug('Chrome storage 更新失败:', error);
    }
  }

  // Chrome runtime 广播通知（兼容已打开的扩展页面，同时携带 data 与展开字段）
  if (typeof chrome !== 'undefined' && chrome?.runtime?.sendMessage) {
    try {
      const result = chrome.runtime.sendMessage({ type, data: payload, ...payload });
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          // 无活跃监听页面时静默忽略
        });
      }
    } catch (error) {
      console.debug('发送 runtime 消息失败:', error);
    }
  }
}
