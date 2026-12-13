import { describe, it, expect, beforeEach, vi } from 'vitest';
import { APP_CONFIG } from '../src/utils/appConfig.js';
import {
  storage,
  getImageUrl,
  convertLinks,
  getMemberByName,
  getMemberByTwitter,
  getMemberDisplayName,
  getDefaultMemberByProject,
  parseBooleanSetting,
  hexToRgb,
  notifyNewTab
} from '../src/utils/util.js';

describe('storage & reset whitelist (P0)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('resetSettings whitelist removes settings without deleting bookmarks, read tweets, gallery, or project', () => {
    // 写入普通设置
    storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER, 'HanamiSaki');
    storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_SEARCH_ENGINE, 'baidu');
    storage.set(APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL, 'data:image/jpeg;base64,abc');
    storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_SAKURA, false);
    storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_TOOLBAR_BUTTON, false);

    // 写入受保护的用户数据
    const bookmarks = [{ id: 1, title: 'Bilibili', url: 'https://www.bilibili.com', icon: '/utils/collect.png' }];
    storage.set(APP_CONFIG.STORAGE_KEYS.USER_BOOKMARKS, bookmarks);
    storage.setString('lastReadTweetId:gakumasu', '1876543210987654321');
    storage.set(APP_CONFIG.STORAGE_KEYS.LOCAL_GALLERY_BG_FILE_INFO, { fileName: 'bg.png', fileId: '1' });
    storage.set(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT, 'shinymasu');

    // 执行白名单重置
    storage.removeKeys(APP_CONFIG.RESETTABLE_SETTING_KEYS);

    // 普通设置应已清除
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER)).toBeNull();
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.DEFAULT_SEARCH_ENGINE)).toBeNull();
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL)).toBeNull();
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_SAKURA)).toBeNull();
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_TOOLBAR_BUTTON)).toBeNull();

    // 用户数据必须完好保留
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.USER_BOOKMARKS)).toEqual(bookmarks);
    expect(storage.getString('lastReadTweetId:gakumasu')).toBe('1876543210987654321');
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.LOCAL_GALLERY_BG_FILE_INFO)).toEqual({ fileName: 'bg.png', fileId: '1' });
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT)).toBe('shinymasu');
  });

  it('preserves long snowflake tweet IDs as exact strings without Number precision loss', () => {
    const snowflakeId = '1876543210987654321';
    storage.setString('lastReadTweetId:gakumasu', snowflakeId);

    const readBack = storage.getString('lastReadTweetId:gakumasu');
    expect(typeof readBack).toBe('string');
    expect(readBack).toBe(snowflakeId);
    expect(readBack === snowflakeId).toBe(true);
  });
});

describe('getImageUrl Nitter mapping (P1)', () => {
  it('maps Nitter media URL to pbs.twimg.com', () => {
    const input = 'https://nitter.kuuro.net/pic/media%2FGabc123.jpg?name=small';
    expect(getImageUrl(input)).toBe('https://pbs.twimg.com/media/Gabc123.jpg?name=small');
  });

  it('maps nt.kuuro.net card_img URL and upgrades name to orig', () => {
    const input = 'https://nt.kuuro.net/pic/card_img%2F12345%2Fxyz%3Fformat%3Djpg%26name%3D800x419';
    expect(getImageUrl(input)).toBe('https://pbs.twimg.com/card_img/12345/xyz?format=jpg&name=orig');
  });

  it('maps amplify_video_thumb and img paths', () => {
    expect(getImageUrl('https://nitter.net/pic/amplify_video_thumb%2F111%2Fimg.jpg'))
      .toBe('https://pbs.twimg.com/amplify_video_thumb/111/img.jpg');
    expect(getImageUrl('https://nitter.net/pic/img%2Favatar.png'))
      .toBe('https://pbs.twimg.com/img/avatar.png');
  });

  it('leaves non-Nitter or invalid URLs untouched', () => {
    expect(getImageUrl('https://example.com/pic/media/test.jpg')).toBe('https://example.com/pic/media/test.jpg');
    expect(getImageUrl('not-a-url')).toBe('not-a-url');
  });
});

describe('dual-project member lookup (P1)', () => {
  it('resolves both gakumasu and shinymasu members accurately', () => {
    expect(getDefaultMemberByProject('gakumasu')).toBe('TsukimuraTemari');
    expect(getDefaultMemberByProject('shinymasu')).toBe('AsakuraTooru');

    const saki = getMemberByName('HanamiSaki', 'gakumasu');
    expect(saki?.memberName).toBeTruthy();

    const tooru = getMemberByName('AsakuraTooru', 'shinymasu');
    expect(tooru?.memberName).toBeTruthy();
    expect(getMemberDisplayName('AsakuraTooru', 'shinymasu')).toBe(tooru.memberName);
    expect(getMemberDisplayName('AsakuraTooru')).toBe(tooru.memberName);

    const byTwitter = getMemberByTwitter(tooru.twitter, 'shinymasu');
    expect(byTwitter?.name).toBe('AsakuraTooru');
  });
});

describe('convertLinks & helpers', () => {
  it('escapes HTML and adds noopener noreferrer to generated links', () => {
    const html = convertLinks('Hello <script>alert(1)</script> https://example.com/a #学マス');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain('href="https://x.com/search?q=%23%E5%AD%A6%E3%83%9E%E3%82%B9"');
  });

  it('parses boolean settings and hex colors safely', () => {
    expect(parseBooleanSetting('false', true)).toBe(false);
    expect(parseBooleanSetting('true', false)).toBe(true);
    expect(parseBooleanSetting(null, true)).toBe(true);
    expect(hexToRgb('#ff8800')).toEqual({ r: 255, g: 136, b: 0 });
    expect(hexToRgb('00ff10')).toEqual({ r: 0, g: 255, b: 16 });
  });

  it('notifyNewTab sends consistent chrome.storage.local and chrome.runtime payloads', () => {
    const setMock = vi.fn(() => Promise.resolve());
    const sendMessageMock = vi.fn(() => Promise.resolve());
    globalThis.chrome = {
      storage: { local: { set: setMock } },
      runtime: { sendMessage: sendMessageMock }
    };

    notifyNewTab('SETTINGS_CHANGE', { showSakura: false });

    expect(setMock).toHaveBeenCalledTimes(1);
    const storageArg = setMock.mock.calls[0][0];
    expect(storageArg.settings_change.showSakura).toBe(false);
    expect(typeof storageArg.settings_change.timestamp).toBe('number');

    expect(sendMessageMock).toHaveBeenCalledTimes(1);
    const msgArg = sendMessageMock.mock.calls[0][0];
    expect(msgArg.type).toBe('SETTINGS_CHANGE');
    expect(msgArg.data.showSakura).toBe(false);
    expect(msgArg.showSakura).toBe(false);

    delete globalThis.chrome;
  });
});
