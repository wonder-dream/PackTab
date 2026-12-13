<template>
  <div ref="root" class="search-bar-wrapper" :class="`size-${size}`">
    <div class="search-bar" :class="{ 'is-focused': isFocused }">
      <!-- 搜索引擎选择器 -->
      <div ref="enginePicker" class="engine-picker" @keydown.esc="engineMenuOpen = false">
        <button
          type="button"
          class="engine-trigger"
          :title="`当前引擎：${currentEngineDef.displayName}`"
          @click.stop="toggleEngineMenu"
        >
          <img
            v-if="showEnginePng(engineName)"
            :src="enginePng(engineName)"
            :alt="currentEngineDef.displayName"
            class="engine-icon"
            draggable="false"
            @error="onEngineIconError(engineName)"
          />
          <span v-else class="engine-badge" :style="engineBadgeStyle(engineName)">
            {{ engineInitial(engineName) }}
          </span>
          <svg class="engine-chevron" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <transition name="dropdown">
          <ul v-if="engineMenuOpen" class="engine-menu">
            <li v-for="engine in engines" :key="engine.name">
              <button type="button" class="engine-option" @click="selectEngine(engine.name)">
                <span class="engine-option-icon">
                  <img
                    v-if="showEnginePng(engine.name)"
                    :src="enginePng(engine.name)"
                    :alt="engine.displayName"
                    draggable="false"
                    @error="onEngineIconError(engine.name)"
                  />
                  <span v-else class="engine-badge small" :style="engineBadgeStyle(engine.name)">
                    {{ engineInitial(engine.name) }}
                  </span>
                </span>
                <span class="engine-option-name">{{ engine.displayName }}</span>
                <svg v-if="engine.name === engineName" class="engine-check" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20 6L9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </li>
          </ul>
        </transition>
      </div>

      <!-- 输入框 -->
      <input
        ref="input"
        v-model="keyword"
        class="search-input"
        type="text"
        aria-label="搜索"
        autocomplete="off"
        spellcheck="false"
        :placeholder="placeholder"
        @focus="onInputFocus"
        @blur="onInputBlur"
        @keydown="onInputKeydown"
      />

      <!-- 清空 -->
      <button
        v-if="keyword"
        type="button"
        class="icon-button clear-button"
        title="清空"
        @click="clearInput"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </button>

      <!-- 提交 -->
      <button type="button" class="icon-button submit-button" title="搜索" @click="performSearch()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.2" />
          <path d="M20 20l-3.6-3.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <!-- 搜索历史 -->
    <transition name="dropdown">
      <div v-if="historyOpen && history.length" class="history-panel" @mousedown.prevent>
        <div class="history-header">
          <span class="history-title">最近搜索</span>
          <span class="history-hint">↑ ↓ 选择 · Esc 关闭</span>
        </div>
        <ul class="history-list">
          <li
            v-for="(item, index) in history"
            :key="item"
            class="history-row"
            :class="{ active: index === activeHistoryIndex }"
            @mouseenter="activeHistoryIndex = index"
          >
            <button type="button" class="history-item" @click="performSearch(item)">
              <svg class="history-clock" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8" />
                <path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span class="history-text">{{ item }}</span>
            </button>
            <button type="button" class="history-remove" title="删除这条记录" @click.stop="removeHistory(item)">
              ×
            </button>
          </li>
        </ul>
        <div class="history-footer">
          <button type="button" class="history-clear" @click="clearAllHistory">清空历史</button>
        </div>
      </div>
    </transition>
  </div>
</template>

<script>
import { searchEngines } from '/src/utils/appConfig.js';
import {
  SEARCH_HISTORY_KEY,
  loadSearchHistory,
  addSearchHistory,
  removeSearchHistoryItem,
  clearSearchHistory
} from '/src/utils/searchHistoryStore.js';

const PNG_ENGINES = ['google', 'baidu', 'bilibili', 'biying'];

const ENGINE_COLORS = {
  google: ['#4285f4', '#34a853'],
  baidu: ['#2932e1', '#4e6ef2'],
  bilibili: ['#fb7299', '#ff9aae'],
  biying: ['#008373', '#00b4a0'],
  github: ['#24292e', '#57606a'],
  duckduckgo: ['#de5833', '#ff7d57']
};

const FALLBACK_GRADIENTS = [
  ['#667eea', '#764ba2'],
  ['#f5576c', '#f093fb'],
  ['#00c6ff', '#0072ff'],
  ['#11998e', '#38ef7d'],
  ['#8e2de2', '#4a00e0'],
  ['#ff416c', '#ff4b2b'],
  ['#00b09b', '#96c93d'],
  ['#e96443', '#904e95'],
  ['#3a7bd5', '#00d2ff'],
  ['#f7971e', '#ffd200']
];

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export default {
  name: 'SearchBar',
  props: {
    currentEngine: { type: String, default: 'google' },
    size: { type: String, default: 'medium' },
    utilsImageUrl: { type: String, default: '/utils/' }
  },
  emits: ['update:currentEngine', 'search'],
  data() {
    return {
      engines: searchEngines,
      engineName: this.currentEngine || 'google',
      keyword: '',
      isFocused: false,
      engineMenuOpen: false,
      historyOpen: false,
      history: [],
      activeHistoryIndex: -1,
      failedEngineIcons: {}
    };
  },
  computed: {
    currentEngineDef() {
      return this.engines.find((engine) => engine.name === this.engineName) || this.engines[0] || {
        name: this.engineName,
        displayName: this.engineName,
        urlTemplate: ''
      };
    },
    placeholder() {
      return `在 ${this.currentEngineDef.displayName} 中搜索… (按 / 聚焦，Tab 切换)`;
    },
    utilsBase() {
      const base = String(this.utilsImageUrl || '/utils/');
      return base.endsWith('/') ? base : `${base}/`;
    }
  },
  watch: {
    currentEngine(value) {
      if (value && value !== this.engineName) {
        this.engineName = value;
      }
    }
  },
  mounted() {
    this.history = loadSearchHistory();
    window.addEventListener('storage', this.onStorageChange);
    document.addEventListener('mousedown', this.onDocumentMouseDown);
  },
  beforeUnmount() {
    window.removeEventListener('storage', this.onStorageChange);
    document.removeEventListener('mousedown', this.onDocumentMouseDown);
  },
  methods: {
    /* ---------- 供父组件调用的方法 ---------- */
    focusInput() {
      this.$refs.input?.focus();
    },

    /* ---------- 引擎 ---------- */
    showEnginePng(name) {
      return PNG_ENGINES.includes(name) && !this.failedEngineIcons[name];
    },
    enginePng(name) {
      return `${this.utilsBase}${name}.png`;
    },
    onEngineIconError(name) {
      this.failedEngineIcons = { ...this.failedEngineIcons, [name]: true };
    },
    engineInitial(name) {
      const engine = this.engines.find((item) => item.name === name);
      const label = engine ? engine.displayName : name;
      return String(label || '?').charAt(0).toUpperCase();
    },
    engineBadgeStyle(name) {
      const pair = ENGINE_COLORS[name] || FALLBACK_GRADIENTS[hashString(name) % FALLBACK_GRADIENTS.length];
      return { background: `linear-gradient(135deg, ${pair[0]}, ${pair[1]})` };
    },
    toggleEngineMenu() {
      this.engineMenuOpen = !this.engineMenuOpen;
      if (this.engineMenuOpen) {
        this.historyOpen = false;
      }
    },
    selectEngine(name) {
      this.engineMenuOpen = false;
      this.setEngine(name);
      this.focusInput();
    },
    setEngine(name) {
      if (!name || name === this.engineName) return;
      this.engineName = name;
      this.$emit('update:currentEngine', name);
    },
    rotateEngine() {
      const list = this.engines;
      if (!list.length) return;
      const index = list.findIndex((engine) => engine.name === this.engineName);
      const next = list[(index + 1) % list.length];
      this.setEngine(next.name);
    },

    /* ---------- 输入 ---------- */
    onInputFocus() {
      this.isFocused = true;
      this.engineMenuOpen = false;
      this.history = loadSearchHistory();
      this.historyOpen = this.history.length > 0;
      this.activeHistoryIndex = -1;
    },
    onInputBlur() {
      this.isFocused = false;
      // 历史面板已阻止 mousedown 抢焦点，无需延迟回调。
      this.historyOpen = false;
      this.activeHistoryIndex = -1;
    },
    onInputKeydown(event) {
      const key = event.key;

      if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.altKey || event.metaKey) return;
      if (key === 'Tab' && !event.shiftKey) {
        event.preventDefault();
        this.rotateEngine();
        return;
      }

      if (key === 'Escape') {
        this.historyOpen = false;
        this.engineMenuOpen = false;
        this.activeHistoryIndex = -1;
        return;
      }

      if (key === 'ArrowDown' || key === 'ArrowUp') {
        if (!this.historyOpen || !this.history.length) return;
        event.preventDefault();
        const count = this.history.length;
        if (key === 'ArrowDown') {
          this.activeHistoryIndex = (this.activeHistoryIndex + 1) % count;
        } else {
          this.activeHistoryIndex = this.activeHistoryIndex <= 0 ? count - 1 : this.activeHistoryIndex - 1;
        }
        return;
      }

      if (key === 'Enter') {
        if (this.historyOpen && this.activeHistoryIndex >= 0) {
          this.performSearch(this.history[this.activeHistoryIndex]);
          return;
        }
        this.performSearch();
      }
    },
    clearInput() {
      this.keyword = '';
      this.focusInput();
    },

    /* ---------- 搜索 ---------- */
    performSearch(rawKeyword) {
      const keyword = String(rawKeyword !== undefined ? rawKeyword : this.keyword).trim();
      if (!keyword) return;

      try {
        this.history = addSearchHistory(keyword);
      } catch (_) {
        // 本地存储不可用时仍正常打开搜索结果。
      }
      const engine = this.currentEngineDef;
      const url = engine.urlTemplate
        ? engine.urlTemplate.replace('%keyword%', encodeURIComponent(keyword))
        : '';

      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
      }

      this.$emit('search', { keyword, engine: engine.name, url });
      this.historyOpen = false;
      this.activeHistoryIndex = -1;
    },

    /* ---------- 历史 ---------- */
    removeHistory(item) {
      this.history = removeSearchHistoryItem(item);
      this.activeHistoryIndex = -1;
      if (!this.history.length) this.historyOpen = false;
    },
    clearAllHistory() {
      this.history = clearSearchHistory();
      this.historyOpen = false;
      this.activeHistoryIndex = -1;
    },
    onStorageChange(event) {
      if (!event || event.key === null || event.key === SEARCH_HISTORY_KEY) {
        this.history = loadSearchHistory();
        this.activeHistoryIndex = -1;
      }
    },
    onDocumentMouseDown(event) {
      const root = this.$refs.root;
      const picker = this.$refs.enginePicker;
      if (this.engineMenuOpen && picker && !picker.contains(event.target)) {
        this.engineMenuOpen = false;
      }
      if (root && !root.contains(event.target)) {
        this.historyOpen = false;
        this.activeHistoryIndex = -1;
      }
    }
  }
};
</script>

<style scoped>
.search-bar-wrapper {
  --bar-height: 56px;
  --bar-radius: 28px;
  --bar-padding: 8px;
  --icon-size: 22px;
  position: relative;
  width: 560px;
  max-width: 92vw;
  margin: 0 auto;
  font-family: inherit;
}

.search-bar-wrapper.size-small {
  width: 440px;
  --bar-height: 46px;
  --bar-radius: 23px;
  --bar-padding: 6px;
  --icon-size: 18px;
}

.search-bar-wrapper.size-medium {
  width: 560px;
}

.search-bar-wrapper.size-large {
  width: 680px;
  --bar-height: 64px;
  --bar-radius: 32px;
  --bar-padding: 10px;
  --icon-size: 24px;
}

@media (max-width: 720px) {
  .search-bar-wrapper {
    width: 92vw;
    --bar-height: 48px;
    --bar-radius: 24px;
    --bar-padding: 6px;
    --icon-size: 18px;
  }
}

/* ---------- 搜索框主体 ---------- */
.search-bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  height: var(--bar-height);
  padding: 0 var(--bar-padding) 0 calc(var(--bar-padding) + 2px);
  box-sizing: border-box;
  border-radius: var(--bar-radius);
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.28);
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.35);
  backdrop-filter: blur(18px) saturate(1.6);
  -webkit-backdrop-filter: blur(18px) saturate(1.6);
  transition: background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
}

.search-bar:hover {
  background: rgba(255, 255, 255, 0.2);
  border-color: rgba(255, 255, 255, 0.38);
}

.search-bar.is-focused {
  background: rgba(255, 255, 255, 0.24);
  border-color: rgba(255, 255, 255, 0.55);
  box-shadow:
    0 12px 40px rgba(0, 0, 0, 0.24),
    0 0 0 3px rgba(255, 255, 255, 0.12),
    0 0 28px rgba(140, 190, 255, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.5);
}

/* ---------- 引擎选择器 ---------- */
.engine-picker {
  position: relative;
  flex-shrink: 0;
}

.engine-trigger {
  display: flex;
  align-items: center;
  gap: 4px;
  height: calc(var(--bar-height) - var(--bar-padding) * 2 - 2px);
  padding: 0 8px;
  border: none;
  border-radius: calc(var(--bar-radius) - var(--bar-padding));
  background: rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  transition: background 0.2s ease;
}

.engine-trigger:hover {
  background: rgba(255, 255, 255, 0.24);
}

.engine-icon {
  width: calc(var(--icon-size) + 2px);
  height: calc(var(--icon-size) + 2px);
  object-fit: contain;
  border-radius: 50%;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.25));
}

.engine-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: calc(var(--icon-size) + 2px);
  height: calc(var(--icon-size) + 2px);
  border-radius: 50%;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45), 0 2px 6px rgba(0, 0, 0, 0.25);
}

.engine-badge.small {
  width: 22px;
  height: 22px;
  font-size: 11px;
}

.engine-chevron {
  width: 14px;
  height: 14px;
  opacity: 0.7;
  transition: transform 0.2s ease;
}

/* ---------- 引擎下拉 ---------- */
.engine-menu {
  position: absolute;
  top: calc(100% + 10px);
  left: 0;
  z-index: 30;
  min-width: 190px;
  margin: 0;
  padding: 6px;
  list-style: none;
  border-radius: 16px;
  background: rgba(30, 34, 44, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(20px) saturate(1.5);
  -webkit-backdrop-filter: blur(20px) saturate(1.5);
}

.engine-option {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: rgba(255, 255, 255, 0.9);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease;
}

.engine-option:hover {
  background: rgba(255, 255, 255, 0.14);
}

.engine-option-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
}

.engine-option-icon img {
  width: 20px;
  height: 20px;
  object-fit: contain;
  border-radius: 50%;
}

.engine-option-name {
  flex: 1;
}

.engine-check {
  width: 16px;
  height: 16px;
  color: #8fd4ff;
}

/* ---------- 输入框 ---------- */
.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 4px;
  border: none;
  background: transparent;
  color: #fff;
  font-size: 15px;
  font-family: inherit;
  letter-spacing: 0.2px;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  outline: none;
}

.size-small .search-input { font-size: 13px; }
.size-large .search-input { font-size: 17px; }

.search-input::placeholder {
  color: rgba(255, 255, 255, 0.62);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}

/* ---------- 图标按钮 ---------- */
.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: calc(var(--bar-height) - var(--bar-padding) * 2 - 6px);
  height: calc(var(--bar-height) - var(--bar-padding) * 2 - 6px);
  flex-shrink: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.icon-button svg {
  width: calc(var(--icon-size) - 2px);
  height: calc(var(--icon-size) - 2px);
}

.icon-button:hover {
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
}

.clear-button:hover {
  transform: scale(1.06);
}

.submit-button {
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
}

.submit-button:hover {
  background: rgba(255, 255, 255, 0.3);
  transform: scale(1.05);
}

/* ---------- 历史面板 ---------- */
.history-panel {
  position: absolute;
  top: calc(100% + 10px);
  left: 0;
  right: 0;
  z-index: 25;
  overflow: hidden;
  border-radius: 18px;
  background: rgba(30, 34, 44, 0.66);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(22px) saturate(1.5);
  -webkit-backdrop-filter: blur(22px) saturate(1.5);
}

.history-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px 6px;
}

.history-title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.6px;
  color: rgba(255, 255, 255, 0.72);
}

.history-hint {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.4);
}

.history-list {
  max-height: 220px;
  margin: 0;
  padding: 0 6px;
  list-style: none;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.25) transparent;
}

.history-list::-webkit-scrollbar { width: 6px; }
.history-list::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.22);
  border-radius: 3px;
}

.history-row {
  display: flex;
  align-items: center;
  border-radius: 10px;
  transition: background 0.15s ease;
}

.history-row.active,
.history-row:hover {
  background: rgba(255, 255, 255, 0.12);
}

.history-item {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
  padding: 9px 8px;
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.86);
  font-size: 13px;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.history-clock {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: rgba(255, 255, 255, 0.5);
}

.history-text {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.history-remove {
  width: 24px;
  height: 24px;
  margin-right: 6px;
  flex-shrink: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: rgba(255, 255, 255, 0.45);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s ease, background 0.15s ease, color 0.15s ease;
}

.history-row:hover .history-remove,
.history-row.active .history-remove {
  opacity: 1;
}

.history-remove:hover {
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
}

.history-footer {
  display: flex;
  justify-content: flex-end;
  padding: 6px 14px 12px;
}

.history-clear {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.5);
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  transition: color 0.15s ease;
}

.history-clear:hover {
  color: #ff9aa8;
}

/* ---------- 过渡 ---------- */
.dropdown-enter-active,
.dropdown-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
