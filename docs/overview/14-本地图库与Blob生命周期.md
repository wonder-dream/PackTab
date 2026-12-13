# 14-本地图库与Blob生命周期

## 按需加载与目录扫描防竞态

- `NewTab.vue` 在 `mounted()` 阶段不再扫描整个图库目录，仅在存在 `localGalleryBgFileInfo` 时调用 `restoreLocalGalleryBackground()` 直接按文件名恢复目标背景。
- 仅在用户点击打开本地图库或重新选择文件夹时触发目录扫描；`loadLocalGallery()` 与 `chooseGalleryFolder()` 统一经由 `scanDirectoryHandle(dirHandle)` 执行。
- `scanDirectoryHandle` 使用递增序号 `galleryScanSeq` + 局部变量 `localImages` / `localUrls` 收集结果，在异步 `getFile()` 前后校验序号与 `isUnmounted`；过期扫描自动释放其局部 URL，绝不覆盖新目录结果。

## 背景切换竞态与 Blob URL 回收

- `setLocalGalleryBackground()` 与 `restoreLocalGalleryBackground()` 共用递增序号 `galleryBgRequestSeq`，采用「先准备（读取文件 + 创建新 URL）→ 校验序号与卸载态 → 提交持久化与运行时状态 → 最后释放旧 Blob URL」的事务顺序。
- 读取失败时释放新 URL 并完好保留旧背景；目录权限暂时未授予时保留用户配置，仅在 `NotFoundError` 时清理失效背景配置。
- 背景图 URL（`localGalleryBgObjectUrl`）与缩略图列表（`galleryObjectUrls`）分池管理，并在 `cancelLocalGalleryBackground()` 与 `beforeUnmount()` 中递增序号、回收所有 Blob URL 并关闭 IndexedDB 连接。
