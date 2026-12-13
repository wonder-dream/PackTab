<template>
  <div v-if="visible" ref="root" class="todo-widget">
    <!-- 展开面板 -->
    <transition name="todo-panel">
      <section v-if="expanded" class="todo-panel" aria-label="今日待办">
        <header class="panel-header">
          <div class="header-title">
            <span class="title-text">今日待办</span>
            <span v-if="todos.length" class="progress-text">{{ completedCount }}/{{ todos.length }}</span>
          </div>
          <div class="header-actions">
            <button
              v-if="completedCount > 0"
              type="button"
              class="header-btn clear-completed"
              title="清除已完成"
              @click="clearCompleted"
            >清除已完成</button>
            <button type="button" class="header-btn collapse-btn" title="收起" @click="collapse">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
        </header>

        <div v-if="todos.length" class="progress-track">
          <span class="progress-fill" :style="{ width: progressPercent + '%' }"></span>
        </div>

        <div class="input-row">
          <input
            ref="input"
            v-model="draft"
            class="todo-input"
            type="text"
            maxlength="120"
            placeholder="添加一件小事…"
            @keydown.enter="onEnter"
          />
          <button
            type="button"
            class="add-btn"
            :disabled="submitting || !draft.trim()"
            title="添加"
            @click="submitTodo"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <ul v-if="todos.length" class="todo-list">
          <li
            v-for="todo in todos"
            :key="todo.id"
            class="todo-item"
            :class="{ completed: todo.completed }"
          >
            <button
              type="button"
              class="check-circle"
              :class="{ checked: todo.completed }"
              :aria-pressed="todo.completed ? 'true' : 'false'"
              @click="toggle(todo.id)"
            >
              <svg v-if="todo.completed" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 6L9 17l-5-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
            <span class="todo-text" :title="todo.text">{{ todo.text }}</span>
            <button type="button" class="remove-btn" title="删除" @click="remove(todo.id)">×</button>
          </li>
        </ul>

        <p v-else class="todo-empty">今天还没有待办，保持专注吧 🌱</p>
      </section>
    </transition>

    <!-- 收起态胶囊按钮 -->
    <button type="button" class="todo-toggle" :class="{ 'is-open': expanded }" @click="toggleExpanded">
      <svg class="toggle-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 6h11M9 12h11M9 18h11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        <path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span class="toggle-label">待办</span>
      <span v-if="pendingCount" class="todo-badge">{{ pendingCount }}</span>
    </button>
  </div>
</template>

<script>
import { ElMessage } from 'element-plus';
import {
  TODOS_KEY,
  loadTodos,
  addTodo,
  toggleTodo,
  removeTodo,
  clearCompletedTodos
} from '/src/utils/todoStore.js';

export default {
  name: 'TodoWidget',
  props: {
    // 由父组件控制显隐（例如 Zen 模式下传 false）
    visible: { type: Boolean, default: true }
  },
  data() {
    return {
      todos: [],
      draft: '',
      submitting: false,
      expanded: false
    };
  },
  computed: {
    pendingCount() {
      return this.todos.filter((todo) => !todo.completed).length;
    },
    completedCount() {
      return this.todos.filter((todo) => todo.completed).length;
    },
    progressPercent() {
      if (!this.todos.length) return 0;
      return Math.round((this.completedCount / this.todos.length) * 100);
    }
  },
  watch: {
    visible(value) {
      if (!value) this.expanded = false;
    }
  },
  mounted() {
    this.todos = loadTodos();
    window.addEventListener('storage', this.onStorageChange);
    document.addEventListener('mousedown', this.onDocumentMouseDown);
    window.addEventListener('keydown', this.onWindowKeydown);
  },
  beforeUnmount() {
    window.removeEventListener('storage', this.onStorageChange);
    document.removeEventListener('mousedown', this.onDocumentMouseDown);
    window.removeEventListener('keydown', this.onWindowKeydown);
  },
  methods: {
    toggleExpanded() {
      this.expanded = !this.expanded;
      if (this.expanded) {
        this.$nextTick(() => this.$refs.input?.focus());
      }
    },
    collapse() {
      this.expanded = false;
    },
    onEnter(event) {
      // 输入法组合输入时回车只用于上屏
      if (event.isComposing || event.keyCode === 229) return;
      this.submitTodo();
    },
    async submitTodo() {
      const draft = this.draft;
      if (!draft.trim() || this.submitting) return;
      this.submitting = true;
      try {
        const result = await addTodo(draft);
        if (result?.added) {
          this.todos = result.todos;
          if (this.draft === draft) this.draft = '';
        } else {
          ElMessage.warning(result?.reason === 'limit_reached'
            ? '待办已达上限，请先清理部分任务'
            : '待办添加失败，请检查本地数据');
        }
      } catch (_) {
        ElMessage.warning('待办保存失败，请检查本地存储空间');
      } finally {
        this.submitting = false;
      }
      this.$nextTick(() => this.$refs.input?.focus());
    },
    async toggle(id) {
      const result = await toggleTodo(id);
      if (Array.isArray(result.todos)) this.todos = result.todos;
    },
    async remove(id) {
      const result = await removeTodo(id);
      if (Array.isArray(result.todos)) this.todos = result.todos;
    },
    async clearCompleted() {
      const result = await clearCompletedTodos();
      if (Array.isArray(result.todos)) this.todos = result.todos;
    },
    onStorageChange(event) {
      if (!event || event.key === null || event.key === TODOS_KEY) {
        this.todos = loadTodos();
      }
    },
    onDocumentMouseDown(event) {
      if (!this.expanded) return;
      const root = this.$refs.root;
      if (root && !root.contains(event.target)) {
        this.expanded = false;
      }
    },
    onWindowKeydown(event) {
      if (event.key === 'Escape' && this.expanded) {
        this.expanded = false;
      }
    }
  }
};
</script>

<style scoped>
.todo-widget {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 90;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-family: inherit;
}

/* ---------- 收起态胶囊 ---------- */
.todo-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 16px;
  border-radius: 22px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.4px;
  cursor: pointer;
  backdrop-filter: blur(18px) saturate(1.6);
  -webkit-backdrop-filter: blur(18px) saturate(1.6);
  box-shadow:
    0 8px 28px rgba(0, 0, 0, 0.22),
    inset 0 1px 0 rgba(255, 255, 255, 0.32);
  transition: background 0.22s ease, transform 0.22s ease, box-shadow 0.22s ease;
}

.todo-toggle:hover {
  background: rgba(255, 255, 255, 0.26);
  transform: translateY(-2px);
  box-shadow:
    0 12px 32px rgba(0, 0, 0, 0.28),
    0 0 20px rgba(255, 255, 255, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.42);
}

.todo-toggle.is-open {
  background: rgba(255, 255, 255, 0.24);
}

.toggle-icon {
  width: 18px;
  height: 18px;
  opacity: 0.9;
}

.todo-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: linear-gradient(135deg, #ff8a8a, #ff5f8f);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  box-shadow: 0 2px 8px rgba(255, 95, 143, 0.4);
}

/* ---------- 展开面板 ---------- */
.todo-panel {
  width: 320px;
  max-width: calc(100vw - 32px);
  margin-bottom: 12px;
  padding: 14px;
  box-sizing: border-box;
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(28, 32, 42, 0.62);
  backdrop-filter: blur(22px) saturate(1.6);
  -webkit-backdrop-filter: blur(22px) saturate(1.6);
  box-shadow:
    0 20px 48px rgba(0, 0, 0, 0.36),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
  color: #fff;
  transform-origin: bottom right;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.header-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.title-text {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
}

.progress-text {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.55);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.header-btn {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.6);
  font-family: inherit;
  font-size: 11px;
  cursor: pointer;
  border-radius: 8px;
  transition: color 0.15s ease, background 0.15s ease;
}

.clear-completed {
  padding: 4px 8px;
}

.clear-completed:hover {
  color: #ffb3c0;
  background: rgba(255, 255, 255, 0.08);
}

.collapse-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
}

.collapse-btn svg {
  width: 16px;
  height: 16px;
}

.collapse-btn:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.12);
}

.progress-track {
  height: 3px;
  margin-bottom: 10px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}

.progress-fill {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: linear-gradient(90deg, #7ee8fa, #80ff72);
  transition: width 0.3s ease;
}

/* ---------- 输入 ---------- */
.input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.todo-input {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  font-family: inherit;
  font-size: 13px;
  outline: none;
  transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}

.todo-input::placeholder {
  color: rgba(255, 255, 255, 0.45);
}

.todo-input:focus {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.45);
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.08);
}

.add-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}

.add-btn svg {
  width: 16px;
  height: 16px;
}

.add-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.3);
  transform: scale(1.05);
}

.add-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* ---------- 列表 ---------- */
.todo-list {
  max-height: 260px;
  margin: 0;
  padding: 0 2px;
  list-style: none;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.25) transparent;
}

.todo-list::-webkit-scrollbar {
  width: 6px;
}

.todo-list::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.22);
  border-radius: 3px;
}

.todo-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 6px;
  border-radius: 10px;
  transition: background 0.15s ease;
}

.todo-item:hover {
  background: rgba(255, 255, 255, 0.08);
}

.check-circle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  padding: 0;
  border: 1.6px solid rgba(255, 255, 255, 0.45);
  border-radius: 50%;
  background: transparent;
  color: #1c2028;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
}

.check-circle svg {
  width: 12px;
  height: 12px;
}

.check-circle:hover {
  border-color: #fff;
  transform: scale(1.1);
}

.check-circle.checked {
  background: linear-gradient(135deg, #7ee8fa, #80ff72);
  border-color: transparent;
}

.todo-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 13px;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.92);
  transition: opacity 0.18s ease;
}

.todo-item.completed .todo-text {
  text-decoration: line-through;
  opacity: 0.45;
}

.remove-btn {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: rgba(255, 255, 255, 0.45);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s ease, background 0.15s ease, color 0.15s ease;
}

.todo-item:hover .remove-btn {
  opacity: 1;
}

.remove-btn:hover {
  background: rgba(255, 90, 110, 0.3);
  color: #fff;
}

.todo-empty {
  margin: 6px 0 4px;
  padding: 18px 8px;
  text-align: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.55);
}

/* ---------- 过渡 ---------- */
.todo-panel-enter-active,
.todo-panel-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.todo-panel-enter-from,
.todo-panel-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.97);
}

@media (max-width: 640px) {
  .todo-widget {
    right: 14px;
    bottom: 14px;
  }

  .todo-panel {
    width: min(320px, calc(100vw - 28px));
  }
}
</style>
