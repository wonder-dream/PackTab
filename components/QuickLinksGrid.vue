<template>
  <div class="quick-links" :class="{ 'is-empty': !bookmarks.length }">
    <!-- 空态引导 -->
    <div v-if="!bookmarks.length" class="empty-guide">
      <button type="button" class="guide-card" @click="$emit('open-add')">
        <span class="guide-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </span>
        <span class="guide-title">添加常用网站</span>
        <span class="guide-hint">把常去的站点放在这里，一键直达</span>
      </button>
    </div>

    <!-- 快捷方式网格 -->
    <div v-else class="links-grid">
      <div
        v-for="(bookmark, index) in visibleBookmarks"
        :key="bookmark.id"
        class="link-cell"
      >
        <a
          class="link-card"
          :href="bookmark.url"
          target="_blank"
          rel="noopener noreferrer"
          :title="bookmark.title"
          @click.prevent="openBookmark(bookmark)"
        >
          <span class="icon-box">
            <img
              v-if="showImage(bookmark)"
              :src="bookmark.icon"
              :alt="bookmark.title"
              class="link-icon"
              draggable="false"
              @error="markFailed(bookmark)"
            />
            <span v-else class="letter-badge" :style="badgeStyle(bookmark)">
              {{ initialOf(bookmark) }}
            </span>
          </span>
          <span class="link-title">{{ bookmark.title }}</span>
        </a>

        <div class="link-actions">
          <button
            type="button"
            class="action-btn"
            title="左移"
            :disabled="index === 0"
            @click.stop.prevent="moveBookmark(index, -1)"
          >←</button>
          <button
            type="button"
            class="action-btn"
            title="右移"
            :disabled="index === visibleBookmarks.length - 1"
            @click.stop.prevent="moveBookmark(index, 1)"
          >→</button>
          <button
            type="button"
            class="action-btn"
            title="编辑"
            @click.stop.prevent="$emit('edit-bookmark', bookmark)"
          >✎</button>
          <button
            type="button"
            class="action-btn danger"
            title="删除"
            @click.stop.prevent="$emit('delete-bookmark', bookmark)"
          >×</button>
        </div>
      </div>

      <!-- 添加快捷方式 -->
      <button
        v-if="bookmarks.length < maxBookmarks"
        type="button"
        class="link-cell add-cell"
        @click="$emit('open-add')"
      >
        <span class="icon-box add-icon-box">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </span>
        <span class="link-title">添加快捷方式</span>
      </button>
    </div>
  </div>
</template>

<script>
const GRADIENTS = [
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
  name: 'QuickLinksGrid',
  props: {
    bookmarks: { type: Array, default: () => [] },
    maxBookmarks: { type: Number, default: 32 }
  },
  emits: ['open-add', 'edit-bookmark', 'delete-bookmark', 'reorder-bookmark'],
  data() {
    return {
      failedIcons: {}
    };
  },
  computed: {
    visibleBookmarks() {
      return (this.bookmarks || []).slice(0, this.maxBookmarks);
    }
  },
  methods: {
    openBookmark(bookmark) {
      if (bookmark && bookmark.url) {
        window.open(bookmark.url, '_blank', 'noopener,noreferrer');
      }
    },
    markFailed({ id, icon }) {
      this.failedIcons[id] = icon;
    },
    isPlaceholderIcon(icon) {
      if (!icon) return true;
      const src = String(icon);
      return /collect\.(png|svg|webp|jpg)$/i.test(src) || /favicon.*default/i.test(src);
    },
    showImage(bookmark) {
      return Boolean(bookmark)
        && Boolean(bookmark.icon)
        && this.failedIcons[bookmark.id] !== bookmark.icon
        && !this.isPlaceholderIcon(bookmark.icon);
    },
    initialOf(bookmark) {
      const title = String(bookmark?.title || '').trim();
      if (title) return title.charAt(0).toUpperCase();
      const url = String(bookmark?.url || '').trim();
      const match = url.replace(/^https?:\/\//, '').match(/[a-zA-Z0-9\u4e00-\u9fa5]/);
      return match ? match[0].toUpperCase() : '★';
    },
    badgeStyle(bookmark) {
      const seed = `${bookmark?.title || ''}|${bookmark?.url || ''}`;
      const pair = GRADIENTS[hashString(seed) % GRADIENTS.length];
      return { background: `linear-gradient(135deg, ${pair[0]}, ${pair[1]})` };
    },
    moveBookmark(index, offset) {
      const fromIndex = index;
      const toIndex = index + offset;
      if (toIndex < 0 || toIndex >= this.visibleBookmarks.length) return;
      this.$emit('reorder-bookmark', {
        fromIndex,
        toIndex,
        bookmark: this.visibleBookmarks[index]
      });
    }
  }
};
</script>

<style scoped>
.quick-links {
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  font-family: inherit;
}

/* ---------- 网格 ---------- */
.links-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, 96px);
  justify-content: center;
  gap: 16px 14px;
  padding: 6px 4px;
}

.link-cell {
  box-sizing: border-box;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: 96px;
  padding: 10px 4px 8px;
  border: 1px solid transparent;
  border-radius: 18px;
  background: transparent;
  font-family: inherit;
  transition: transform 0.22s cubic-bezier(0.25, 0.46, 0.45, 0.94),
    background 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
}

.link-cell:hover,
.link-cell:focus-within {
  transform: translateY(-4px);
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.22);
  box-shadow:
    0 10px 28px rgba(0, 0, 0, 0.22),
    inset 0 1px 0 rgba(255, 255, 255, 0.25);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.link-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-decoration: none;
  color: inherit;
}

/* ---------- 图标盒 ---------- */
.icon-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow:
    0 6px 16px rgba(0, 0, 0, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.3);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  overflow: hidden;
  transition: transform 0.22s ease, box-shadow 0.22s ease;
}

.link-cell:hover .icon-box {
  transform: scale(1.06);
  box-shadow:
    0 10px 22px rgba(0, 0, 0, 0.24),
    0 0 18px rgba(255, 255, 255, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.4);
}

.link-icon {
  width: 28px;
  height: 28px;
  object-fit: contain;
  border-radius: 6px;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.28));
}

.letter-badge {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: #fff;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
}

/* ---------- 标题 ---------- */
.link-title {
  display: block;
  width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-align: center;
  color: #fff;
  font-size: 12px;
  line-height: 1.4;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
}

/* ---------- 悬浮操作条 ---------- */
.link-actions {
  position: absolute;
  left: 50%;
  bottom: -14px;
  z-index: 5;
  display: flex;
  gap: 2px;
  padding: 3px 5px;
  border-radius: 999px;
  background: rgba(30, 34, 44, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  transform: translate(-50%, 4px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.link-cell:hover .link-actions,
.link-cell:focus-within .link-actions {
  opacity: 1;
  pointer-events: auto;
  transform: translate(-50%, 0);
}

.action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: rgba(255, 255, 255, 0.82);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.action-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
}

.action-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.action-btn.danger:hover {
  background: rgba(255, 90, 110, 0.35);
  color: #fff;
}

/* ---------- 添加格 ---------- */
.add-cell {
  border: 1px dashed rgba(255, 255, 255, 0.3);
  background: rgba(255, 255, 255, 0.05);
  cursor: pointer;
  color: rgba(255, 255, 255, 0.8);
}

.add-cell:hover {
  border-color: rgba(255, 255, 255, 0.55);
  background: rgba(255, 255, 255, 0.14);
}

.add-icon-box {
  border-style: dashed;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.75);
}

.add-icon-box svg {
  width: 22px;
  height: 22px;
}

.add-cell .link-title {
  color: rgba(255, 255, 255, 0.82);
}

/* ---------- 空态 ---------- */
.empty-guide {
  display: flex;
  justify-content: center;
  padding: 10px;
}

.guide-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 240px;
  padding: 24px 32px;
  box-sizing: border-box;
  border: 1px dashed rgba(255, 255, 255, 0.32);
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
  font-family: inherit;
  cursor: pointer;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
  transition: background 0.22s ease, border-color 0.22s ease, transform 0.22s ease;
}

.guide-card:hover {
  transform: translateY(-3px);
  background: rgba(255, 255, 255, 0.15);
  border-color: rgba(255, 255, 255, 0.55);
}

.guide-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.26);
}

.guide-icon svg {
  width: 20px;
  height: 20px;
}

.guide-title {
  font-size: 14px;
  font-weight: 600;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
}

.guide-hint {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.65);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
}

@media (max-width: 640px) {
  .links-grid {
    grid-template-columns: repeat(auto-fit, 80px);
    gap: 12px 8px;
  }

  .link-cell {
    width: 80px;
  }

  .icon-box {
    width: 44px;
    height: 44px;
  }
}
</style>
