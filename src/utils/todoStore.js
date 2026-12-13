import { APP_CONFIG } from './appConfig.js';

export const TODOS_KEY = APP_CONFIG.STORAGE_KEYS.USER_TODOS || 'userTodos';
export const TODOS_LOCK_NAME = 'packtab-user-todos';
export const MAX_TODOS = 100;

// 进程内串行队列，作为无 Web Locks 环境（如测试/旧环境）的互斥兜底
let fallbackLockQueue = Promise.resolve();

// 严格读取：区分“空数据”与“原始数据损坏”，防止写入时静默覆盖损坏数据
export function readTodosStrict() {
  const savedStr = localStorage.getItem(TODOS_KEY);
  if (savedStr === null || savedStr === '') {
    return { ok: true, todos: [] };
  }
  try {
    const parsed = JSON.parse(savedStr);
    if (!Array.isArray(parsed)) {
      return { ok: false, todos: [], error: new Error('待办存储格式非数组') };
    }
    const todos = parsed
      .filter((item) => item && typeof item === 'object')
      .map((todo) => ({
        ...todo,
        text: String(todo.text || '').trim(),
        completed: Boolean(todo.completed)
      }))
      .filter((todo) => todo.text);
    return { ok: true, todos };
  } catch (error) {
    console.error('解析待办数据失败:', error);
    return { ok: false, todos: [], error };
  }
}

export function loadTodos() {
  const result = readTodosStrict();
  return result.ok ? result.todos : [];
}

export function saveTodos(todos) {
  const list = Array.isArray(todos) ? todos : [];
  localStorage.setItem(TODOS_KEY, JSON.stringify(list));
  return list;
}

// 使用 Web Locks API 实现跨标签页排他互斥，确保读-改-写原子性
export async function withTodoLock(task) {
  if (typeof navigator !== 'undefined' && navigator?.locks?.request) {
    return navigator.locks.request(TODOS_LOCK_NAME, { mode: 'exclusive' }, task);
  }
  const run = fallbackLockQueue.then(task, task);
  fallbackLockQueue = run.then(() => undefined, () => undefined);
  return run;
}

function nextTodoId(todos) {
  const now = Date.now();
  const maxExistingId = todos.reduce((max, t) => (typeof t.id === 'number' && t.id > max ? t.id : max), 0);
  return now > maxExistingId ? now : maxExistingId + 1;
}

export async function addTodo(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    return { added: false, todos: loadTodos(), reason: 'empty_text' };
  }

  return withTodoLock(async () => {
    const read = readTodosStrict();
    if (!read.ok) {
      return { added: false, todos: [], reason: 'corrupted_storage', error: read.error };
    }

    const latest = read.todos;
    if (latest.length >= MAX_TODOS) {
      return { added: false, todos: latest, reason: 'limit_reached' };
    }

    const todo = {
      id: nextTodoId(latest),
      text: trimmed,
      completed: false,
      createdAt: new Date().toISOString()
    };

    // 最新待办放在数组头部
    const next = [todo, ...latest];
    saveTodos(next);
    return { added: true, todo, todos: next };
  });
}

export async function toggleTodo(id) {
  const targetId = String(id);
  return withTodoLock(async () => {
    const read = readTodosStrict();
    if (!read.ok) {
      return { updated: false, todos: [], reason: 'corrupted_storage', error: read.error };
    }

    const latest = read.todos;
    const index = latest.findIndex((t) => String(t.id) === targetId);
    if (index === -1) {
      return { updated: false, todos: latest, reason: 'not_found' };
    }

    const existing = latest[index];
    const completed = !existing.completed;
    const updatedItem = {
      ...existing,
      completed,
      completedAt: completed ? new Date().toISOString() : null
    };

    const next = latest.map((item, i) => (i === index ? updatedItem : item));
    saveTodos(next);
    return { updated: true, todo: updatedItem, todos: next };
  });
}

export async function removeTodo(id) {
  const targetId = String(id);
  return withTodoLock(async () => {
    const read = readTodosStrict();
    if (!read.ok) {
      return { removed: false, todos: [], reason: 'corrupted_storage', error: read.error };
    }

    const next = read.todos.filter((t) => String(t.id) !== targetId);
    saveTodos(next);
    return { removed: true, todos: next };
  });
}

export async function clearCompletedTodos() {
  return withTodoLock(async () => {
    const read = readTodosStrict();
    if (!read.ok) {
      return { cleared: 0, todos: [], reason: 'corrupted_storage', error: read.error };
    }

    const latest = read.todos;
    const remaining = latest.filter((t) => !t.completed);
    const cleared = latest.length - remaining.length;
    saveTodos(remaining);
    return { cleared, todos: remaining };
  });
}
