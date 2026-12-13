import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('flower.js sakura animation lifecycle (P1)', () => {
  let activeRafCallbacks;
  let nextRafId;
  let origRAF;
  let origCAF;
  let origImage;
  let origGetContext;

  beforeEach(() => {
    document.body.innerHTML = '';
    activeRafCallbacks = new Map();
    nextRafId = 1;

    origRAF = window.requestAnimationFrame;
    origCAF = window.cancelAnimationFrame;
    origImage = globalThis.Image;
    origGetContext = HTMLCanvasElement.prototype.getContext;

    window.requestAnimationFrame = vi.fn((cb) => {
      const id = nextRafId++;
      activeRafCallbacks.set(id, cb);
      return id;
    });
    window.cancelAnimationFrame = vi.fn((id) => {
      activeRafCallbacks.delete(id);
    });

    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      drawImage: vi.fn(),
      clearRect: vi.fn(),
    }));

    // 模拟图片同步加载完成
    globalThis.Image = class MockImage {
      constructor() {
        this.complete = true;
        this._src = '';
      }
      set src(val) {
        this._src = val;
        if (typeof this.onload === 'function') {
          this.onload();
        }
      }
      get src() {
        return this._src;
      }
    };

    const flowerPath = path.resolve(process.cwd(), 'public/js/flower.js');
    const code = fs.readFileSync(flowerPath, 'utf8');
    window.eval(code);
  });

  afterEach(() => {
    if (typeof window.stopSakura === 'function') {
      window.stopSakura();
    }
    window.requestAnimationFrame = origRAF;
    window.cancelAnimationFrame = origCAF;
    globalThis.Image = origImage;
    HTMLCanvasElement.prototype.getContext = origGetContext;
  });

  it('does not auto-start on script load, stays idempotent across 20 toggles, and stops RAF completely', () => {
    // 加载脚本后不应自动启动，防止与 NewTab 手动 startSakura 双重启动
    expect(document.querySelectorAll('#canvas_sakura')).toHaveLength(0);
    expect(window.isSakuraRunning()).toBe(false);
    expect(activeRafCallbacks.size).toBe(0);

    for (let i = 0; i < 20; i++) {
      window.startSakura();
      window.startSakura(); // 连续重复调用应幂等
      expect(document.querySelectorAll('#canvas_sakura')).toHaveLength(1);
      expect(window.isSakuraRunning()).toBe(true);
      expect(activeRafCallbacks.size).toBe(1);

      window.stopSakura();
      expect(document.querySelectorAll('#canvas_sakura')).toHaveLength(0);
      expect(window.isSakuraRunning()).toBe(false);
      expect(activeRafCallbacks.size).toBe(0);
    }
  });
});
