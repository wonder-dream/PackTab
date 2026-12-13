# 13-书签并发控制与WebLocks

## 核心实现

- 独立存储层：`src/utils/bookmarkStore.js`，管理 `userBookmarks`（上限 15 条）。
- **跨标签页原子写（Web Locks API）**：`withBookmarkLock()` 优先调用 `navigator.locks.request('imas-user-bookmarks', { mode: 'exclusive' }, task)`，在不支持 Web Locks 的环境（如单元测试 jsdom）使用进程内 Promise 串行队列兜底。新增、删除、上限检查与 ID 分配全部在排他锁内执行。
- **损坏数据保护**：`readBookmarksStrict()` 区分「存储为空」与「JSON 解析失败/非数组」，写入前遇到损坏数据时返回 `corrupted_storage` 并拒绝覆写原存储。
- **图标与表单保护**：
  - `addBookmarkToStore` 默认按最终 `normalizedUrl` 重新计算 favicon（仅当 `isCustomIcon: true` 时保留传入图标），避免 500ms 防抖窗口内保存默认或旧 URL 图标。
  - `AddBookmarkForm.vue` 仅在弹窗打开时重置表单，`value.icon` 变化时只更新图标字段，不覆盖用户正在输入的备注；回车提交前检查 `e.isComposing`。
  - `BookmarkManager.vue` 监听 `window.storage` 实时同步其他标签页书签，并在 `beforeUnmount` 清理防抖定时器与监听器。
