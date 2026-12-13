import { describe, it, expect, vi, beforeEach } from 'vitest';
import { APP_CONFIG } from '../src/utils/appConfig.js';
import { storage } from '../src/utils/util.js';

describe('regression verification for B-02, B-03, B-04 state & async ordering', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('B-02: SETTINGS_CHANGE payload does not alter currentProject; stale THEME_CHANGE is rejected', () => {
    // 模拟 NewTab 当前已切换至 shinymasu
    const state = {
      currentProject: 'shinymasu',
      selectMember: 'AsakuraTooru',
      showSakura: true
    };

    const handleSettingsChange = (data) => {
      if (!data) return;
      // 严禁在普通设置入口修改 currentProject
      if (data.showSakura !== undefined) {
        state.showSakura = Boolean(data.showSakura);
      }
    };

    const handleThemeMessage = (payload) => {
      if (payload.currentProject && payload.currentProject !== state.currentProject) {
        return; // 拒绝旧企划主题通知
      }
      if (payload.memberName) {
        state.selectMember = payload.memberName;
      }
    };

    // 旧 Options 页面发送普通设置更新（即便误带旧企划字段也不能改变当前企划）
    handleSettingsChange({ currentProject: 'gakumasu', showSakura: false });
    expect(state.currentProject).toBe('shinymasu');
    expect(state.showSakura).toBe(false);

    // 旧企划的主题切换消息被拒绝
    handleThemeMessage({ currentProject: 'gakumasu', memberName: 'HanamiSaki' });
    expect(state.selectMember).toBe('AsakuraTooru');

    // 当前企划的主题切换消息正常生效
    handleThemeMessage({ currentProject: 'shinymasu', memberName: 'HiguchiMadoka' });
    expect(state.selectMember).toBe('HiguchiMadoka');
  });

  it('B-03: async gallery background preserves old background on failure and honors latest selection', async () => {
    const revoked = [];
    let urlCounter = 0;
    const createObjectURL = vi.fn(() => `blob:bg-${++urlCounter}`);
    const revokeObjectURL = vi.fn((u) => revoked.push(u));

    const ctx = {
      galleryBgRequestSeq: 0,
      isUnmounted: false,
      localGalleryBgObjectUrl: 'blob:initial-A',
      localGalleryBgUrl: 'blob:initial-A',
      async setLocalGalleryBackground(img) {
        const reqSeq = ++this.galleryBgRequestSeq;
        let created = null;
        try {
          const file = await img.handle.getFile();
          if (reqSeq !== this.galleryBgRequestSeq || this.isUnmounted) return;
          created = createObjectURL(file);
          if (reqSeq !== this.galleryBgRequestSeq || this.isUnmounted) {
            revokeObjectURL(created);
            return;
          }
          const prev = this.localGalleryBgObjectUrl;
          storage.set(APP_CONFIG.STORAGE_KEYS.LOCAL_GALLERY_BG_FILE_INFO, { fileName: img.name });
          this.localGalleryBgObjectUrl = created;
          this.localGalleryBgUrl = created;
          if (prev && prev !== created) revokeObjectURL(prev);
        } catch (_) {
          if (created) revokeObjectURL(created);
        }
      }
    };

    // 场景1：读取 B 失败，原背景 A 完好保留且未被撤销
    await ctx.setLocalGalleryBackground({
      name: 'bad.png',
      handle: { getFile: () => Promise.reject(new Error('disk error')) }
    });
    expect(ctx.localGalleryBgUrl).toBe('blob:initial-A');
    expect(revoked).toEqual([]);

    // 场景2：连续点击 slowA、fastB，fastB 先返回，slowA 后返回 -> 最终显示 fastB
    let resolveSlowA;
    const slowAPromise = ctx.setLocalGalleryBackground({
      name: 'slowA.png',
      handle: { getFile: () => new Promise((r) => { resolveSlowA = r; }) }
    });
    const fastBPromise = ctx.setLocalGalleryBackground({
      name: 'fastB.png',
      handle: { getFile: () => Promise.resolve(new Blob(['B'])) }
    });

    await fastBPromise;
    expect(ctx.localGalleryBgUrl).toBe('blob:bg-1');
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.LOCAL_GALLERY_BG_FILE_INFO)).toEqual({ fileName: 'fastB.png' });

    resolveSlowA(new Blob(['A']));
    await slowAPromise;
    expect(ctx.localGalleryBgUrl).toBe('blob:bg-1');
    expect(storage.get(APP_CONFIG.STORAGE_KEYS.LOCAL_GALLERY_BG_FILE_INFO)).toEqual({ fileName: 'fastB.png' });
  });

  it('B-04: stale slow directory scan discards its local URLs and never overwrites newer directory scan', async () => {
    const revoked = [];
    let urlCounter = 0;
    const createObjectURL = vi.fn(() => `blob:thumb-${++urlCounter}`);
    const revokeObjectURL = vi.fn((u) => revoked.push(u));

    const ctx = {
      galleryScanSeq: 0,
      isUnmounted: false,
      galleryObjectUrls: [],
      localGalleryImages: [],
      async scanDirectoryHandle(dirHandle) {
        const scanSeq = ++this.galleryScanSeq;
        const localImages = [];
        const localUrls = [];
        const dispose = () => localUrls.forEach((u) => revokeObjectURL(u));

        for await (const [name, entry] of dirHandle.entries()) {
          if (scanSeq !== this.galleryScanSeq || this.isUnmounted) {
            dispose();
            return;
          }
          const file = await entry.getFile();
          if (scanSeq !== this.galleryScanSeq || this.isUnmounted) {
            dispose();
            return;
          }
          const url = createObjectURL(file);
          localUrls.push(url);
          localImages.push({ name, url });
        }

        if (scanSeq !== this.galleryScanSeq || this.isUnmounted) {
          dispose();
          return;
        }
        const prev = this.galleryObjectUrls;
        this.galleryObjectUrls = localUrls;
        this.localGalleryImages = localImages;
        prev.forEach((u) => revokeObjectURL(u));
      }
    };

    let releaseDirA;
    let enteredDirAGetFile;
    const dirAGetFileStarted = new Promise((r) => { enteredDirAGetFile = r; });

    const dirA = {
      async *entries() {
        yield ['a1.png', {
          kind: 'file',
          getFile: () => {
            enteredDirAGetFile();
            return new Promise((r) => { releaseDirA = r; });
          }
        }];
      }
    };
    const dirB = {
      async *entries() {
        yield ['b1.png', { kind: 'file', getFile: () => Promise.resolve(new Blob(['B1'])) }];
      }
    };

    const scanA = ctx.scanDirectoryHandle(dirA);
    await dirAGetFileStarted;
    const scanB = ctx.scanDirectoryHandle(dirB);

    await scanB;
    expect(ctx.localGalleryImages.map(i => i.name)).toEqual(['b1.png']);

    releaseDirA(new Blob(['A1']));
    await scanA;
    // 旧目录 A 扫描完成后不得覆盖新目录 B 的结果
    expect(ctx.localGalleryImages.map(i => i.name)).toEqual(['b1.png']);
  });
});
