# 26-12-13-15 通用资源包Framework底座与三页面接入

## 阶段摘要

完成「通用资源包浏览器插件 Framework」Phase 1：建成零特定 IP 硬编码的 `src/framework/` 核心底座、内置示例包适配器 `src/packs/`，并完成 `NewTab.vue`、`Options.vue`、`PopPlugin.vue`、`util.js` 的全面接入与全量测试/构建验收。

## 执行流水

1. **底座搭建（`subq` 并行双 Worker）**：
   - 创建 `src/framework/schema/{types,validator}.ts`、`assets/{assetStore,assetUrlPool}.ts`、`registry/{packStore,packRegistry}.ts`、`capabilities/capabilityResolver.ts`、`effects/effectRegistry.ts`、`index.ts` 及 `src/packs/builtinPacks.ts`。
2. **`Astra 6.3` 深度代码审查与 P0/P1 根治**：
   - 检出并修复 2 个 P0（`validator.ts` Hex 正则非捕获组致 `match[1]` 抛 `TypeError`；`builtinPacks.ts` 双重断言未真正转换 Schema）与 7 个 P1（`assetUrlPool.ts` Symbol Token 防异步 release 竞态；`assetStore.ts` 改用 `openCursor()` 避开 `openKeyCursor` 删除异常；`packStore.ts` 等待 `tx.oncomplete` 且消除失败按次降级分裂；`packRegistry.ts` 改用 Map + 串行写队列防跨 `await` 下标误删；抽象 `src/framework/indexedDb.ts` 统一管理连接生命周期与 `versionchange`）。
3. **三页面与工具层去硬编码接入（`Astra 6.3`）**：
   - 新增 `src/packs/usePackView.js` 统一处理三页面资源包初始化、变更订阅、URL 解析与释放。
   - `util.js`、`PopPlugin.vue`、`Options.vue`、`NewTab.vue` 彻底移除 `gakumasuConfig` / `shinymasuConfig` 直接依赖；企划选择弹窗改为动态遍历 `allPacks`；推文/Live 按 `capabilities` 自动显示或优雅降级；樱花特效交由 `EffectRegistry` 管理；保留全部原有 `localStorage` 键名零破坏兼容。
4. **单元测试建设（`subq`）**：
   - 新增 `tests/framework.test.js`（34 条新用例），覆盖 Schema 校验、安全边界、AssetStore/AssetUrlPool、PackRegistry、Capabilities、EffectRegistry 与内置示例包校验。

## 最终验证

- `npm test`：5 个测试文件，54 / 54 用例全部通过。
- `npm run compile`（`vue-tsc --noEmit`）：0 errors。
- `npm run build`（Chrome MV3）与 `npm run build:firefox`（Firefox MV2）：双端构建均通过。
- 去硬编码核验：`src/framework/` 零特定 IP 字样，三页面与 `util.js` 零 `gakumasuConfig` / `shinymasuConfig` 直接导入。
