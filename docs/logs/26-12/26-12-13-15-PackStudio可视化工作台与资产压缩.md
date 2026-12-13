# 26-12-13-15 PackStudio可视化工作台与资产压缩

## 阶段摘要

完成「通用资源包浏览器插件 Framework」Phase 2：新增图片压缩入库、资源包克隆工具与 `PackStudio.vue` 可视化工作台，接入设置页并实现跨页 `PACKS_CHANGE` 实时同步。

## 执行流水

1. **框架辅助模块（`subq`）**：
   - 新增 `src/framework/assets/imageCompress.ts`（`compressImageBlob` + `formatBytes`）：Canvas 缩放编码 WebP/JPEG，支持 `maxBytes` 迭代降质与无 Canvas 环境安全回退。
   - 新增 `src/framework/registry/packCloning.ts`（`clonePackToCustom`、`uniquePackId`、`createEmptyCustomPackDraft`）：支持深拷贝内置/自定义包并复制 IndexedDB 资产至新前缀。
   - 新增 `tests/packStudioHelpers.test.js`（19 条用例）。
2. **可视化工作台与跨页同步（`subq`）**：
   - 新增 `components/PackStudio.vue`：毛玻璃风格资源包工作台，支持查看内置/自定义包列表与 IndexedDB 占用、设为当前包、克隆内置包、新建/编辑/删除自定义包（基础信息、Logo/标题图、Feeds/Events/Effects 开关、主题项增删改及头像/壁纸上传压缩入库），预留 `extra-actions` 插槽供 Phase 3 扩展。
   - `entrypoints/options/Options.vue` 挂载 `<PackStudio />`；`PackRegistry` 新增串行 `reloadCustomPacks()`；`src/packs/usePackView.js` 增加 `PACKS_CHANGE` / `packs_change` 监听与卸载清理。
3. **`Astra 6.3` 审查与去重打磨**：
   - 消除 `util.js` 重复实现，将 `src/packs/packStudio.js` 收敛为纯 re-export。
   - 强化 `assetStore.ts`、`packStore.ts`、`packRegistry.ts`、`PackStudio.vue` 的资源回收与异常边界。

## 最终验证

- `npm run ci` 全量通过：`check:purity`（12 个 framework 文件洁净）、`npm test`（6 文件 / 73 用例全绿）、`vue-tsc --noEmit`（0 errors）、Chrome MV3 与 Firefox MV2 双端构建通过。
