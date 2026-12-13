# 18-PackStudio与资产压缩

## 图片压缩与包克隆（`src/framework/`）

- `src/framework/assets/imageCompress.ts`：`compressImageBlob()` 在浏览器内按 `maxWidth` / `quality` / `maxBytes` 迭代压缩为 WebP/JPEG Blob，严格在 `onload`/`onerror` 中 `URL.revokeObjectURL`；无 Canvas 环境自动回退原 Blob。`formatBytes()` 用于展示 IndexedDB 存储占用。
- `src/framework/registry/packCloning.ts`：`clonePackToCustom()` 深拷贝任意内置或自定义包为 `source: 'local'`，复制 `idb` 资产到新包前缀 `pack:<newId>:` 并保留 `builtin`/`url` 引用；`createEmptyCustomPackDraft()` 生成合法新建草稿。

## 资源包工作台（`components/PackStudio.vue`）

- 挂载于 `Options.vue`，提供内置/自定义包列表、IndexedDB 总占用统计、切换当前包、克隆内置包、新建/编辑/删除自定义包（含删除当前包自动回退默认包）。
- 主题项支持增删改、拾色器、分组标签、外链、`feedKey` 及头像/壁纸上传压缩入 IndexedDB；通过独立 `AssetUrlPool` 解析预览并在卸载时 `releaseAll()`。
- 顶部预留 `extra-actions` 具名插槽用于扩展导入/导出与远程源操作；写操作后通过 `notifyNewTab('PACKS_CHANGE', ...)` 触发 `usePackView.js` 调用 `reloadCustomPacks()` 实现多标签页实时同步。
