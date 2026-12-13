<template>
  <dialog ref="dialog" class="bookmark-editor" aria-labelledby="editor-title"
          @cancel.prevent="emitClose" @click.self="emitClose" @keydown.stop>
    <form :style="backgroundStyle" @submit.prevent="save">
      <div class="sheet">
        <header>
          <img :src="model.icon" alt="图标预览" width="32" height="32" @error="onIconError" />
          <h2 id="editor-title">{{ editingBookmark ? '编辑快捷方式' : '新增快捷方式' }}</h2>
          <button type="button" aria-label="关闭" @click="emitClose">×</button>
        </header>
        <label>网址
          <input autofocus required inputmode="url" autocomplete="off" v-model="model.url"
                 placeholder="example.com" :disabled="saving" @input="onUrlInput" />
        </label>
        <label>名称
          <input v-model="model.title" maxlength="20" placeholder="给网站起个名字" :disabled="saving" />
        </label>
        <span v-if="error" role="alert">{{ error }}</span>
        <footer>
          <button type="button" @click="emitClose">取消</button>
          <button type="submit" :disabled="saving || !model.url.trim()">{{ saving ? '保存中…' : '保存' }}</button>
        </footer>
      </div>
    </form>
  </dialog>
</template>

<script>
import {
  addBookmarkToStore, updateBookmarkInStore, getDefaultBookmarkIcon,
  getWebsiteIcon, normalizeBookmarkUrl, MAX_BOOKMARKS
} from '/src/utils/bookmarkStore.js'

export default {
  name: 'AddBookmarkForm',
  props: {
    visible: { type: Boolean, default: false },
    backgroundStyle: { type: Object, default: () => ({}) },
    editingBookmark: { type: Object, default: null },
    value: { type: Object, default: () => ({}) }
  },
  emits: ['close', 'bookmark-added', 'bookmark-updated', 'url-input'],
  data() {
    return {
      model: { url: '', title: '', icon: getDefaultBookmarkIcon() },
      saving: false, error: '', previewTimer: null, session: 0
    };
  },
  mounted() { this.reset(); },
  beforeUnmount() {
    this.session++;
    clearTimeout(this.previewTimer);
    this.$refs.dialog?.close();
  },
  watch: {
    visible: 'reset',
    editingBookmark: 'reset',
    'value.icon'(icon) {
      if (this.visible && !this.editingBookmark && icon && this.value.url === this.model.url) {
        this.model.icon = icon;
      }
    }
  },
  methods: {
    reset() {
      this.session++;
      clearTimeout(this.previewTimer);
      this.saving = false;
      this.error = '';
      const source = this.visible ? (this.editingBookmark || this.value) : null;
      this.model = {
        url: String(source?.url || ''), title: String(source?.title || ''),
        icon: source?.icon || getWebsiteIcon(source?.url)
      };
      if (this.visible) this.$refs.dialog.showModal();
      else this.$refs.dialog.close();
    },
    emitClose() { this.$emit('close'); },
    onUrlInput(event) {
      const url = event.target.value;
      this.$emit('url-input', url);
      clearTimeout(this.previewTimer);
      this.previewTimer = setTimeout(() => {
        const original = this.editingBookmark || this.value;
        this.model.icon = original?.icon && normalizeBookmarkUrl(url) === original.url
          ? original.icon : getWebsiteIcon(url);
      }, 400);
    },
    onIconError(event) {
      const fallback = getDefaultBookmarkIcon();
      if (event.target.getAttribute('src') !== fallback) event.target.src = fallback;
    },
    async save() {
      if (!this.visible || this.saving) return;
      const url = normalizeBookmarkUrl(this.model.url);
      try { new URL(url); } catch {
        this.error = '请输入有效的网址';
        return;
      }
      const session = this.session;
      const editingBookmark = this.editingBookmark;
      const original = editingBookmark || this.value;
      const title = this.model.title.trim();
      // 旧记录未存图标类型。同址编辑保留原图，换址后按最终网址计算，不能用延迟预览。
      const isCustomIcon = Boolean(original?.icon && (original.isCustomIcon ||
        (editingBookmark && url === original.url && original.icon !== getWebsiteIcon(url) && original.icon !== getDefaultBookmarkIcon())));
      const icon = isCustomIcon ? original.icon : getWebsiteIcon(url);
      this.saving = true;
      this.error = '';
      try {
        const result = editingBookmark
          ? await updateBookmarkInStore(editingBookmark.id, { url, title, icon, isCustomIcon })
          : await addBookmarkToStore({ url, title, icon, isCustomIcon });
        if (result.updated || result.added) {
          // 即使弹窗已重开，也通知管理器重新读取；不能关闭新会话。
          this.$emit(editingBookmark ? 'bookmark-updated' : 'bookmark-added', result.bookmark);
          if (session === this.session) this.emitClose();
        } else if (session === this.session) {
          this.error = ({ limit_reached: `最多添加 ${MAX_BOOKMARKS} 个快捷方式`, not_found: '该快捷方式已被删除',
            corrupted_storage: '书签数据异常，未覆盖原数据' })[result.reason] || '请检查网址';
        }
      } catch {
        if (session === this.session) this.error = '保存失败，请重试';
      } finally {
        if (session === this.session) this.saving = false;
      }
    }
  }
};
</script>

<style scoped>
.bookmark-editor { width: min(400px, 92vw); padding: 0; border: 1px solid #ffffff35; border-radius: 24px; background: #203039; color: white; box-shadow: 0 24px 80px #0005; }
.bookmark-editor::backdrop { background: #07151d75; backdrop-filter: blur(9px); }
.sheet { display: grid; gap: 20px; padding: 26px; background: #101e29c9; backdrop-filter: blur(18px); }
header, footer { display: flex; gap: 12px; align-items: center; justify-content: flex-end; }
h2 { margin: 0 auto 0 0; font-size: 18px; }
label { display: grid; gap: 8px; font-size: 13px; }
input, button { border-radius: 12px; color: inherit; font: inherit; padding: 11px 16px; background: #ffffff14; border: 1px solid #ffffff38; }
input { min-width: 0; font-size: 15px; }
input::placeholder { color: #ffffffab; }
button { cursor: pointer; }
header button { padding: 4px 10px; font-size: 20px; }
button[type=submit] { background: #c2f3df; color: #153e37; font-weight: 600; }
button:hover { border-color: white; }
button:disabled { opacity: .55; cursor: default; }
[role=alert] { color: #ffc3b7; }
</style>
