# 17-通用资源包Framework底座

## 核心模块（`src/framework/`）

- **Schema 与校验**：`schema/types.ts` 定义完全去领域化的 `PackManifest`、`ThemeItem`、`AssetRef`（`builtin | idb | url`）、`PackCapabilities`；`schema/validator.ts` 校验 ID 格式、主题唯一性、3/6 位 Hex 颜色、`http(s):` URL 白名单与防 `..` 路径穿越。
- **IndexedDB 与资源池**：`indexedDb.ts` 统一管理连接与事务提交及 `versionchange` 清理；`assets/assetStore.ts`（`ext-pack-assets`）提供 Blob 存取、前缀删除与占用统计；`assets/assetUrlPool.ts` 以 Symbol Token 防异步释放竞态并统一 `URL.revokeObjectURL`。
- **注册表**：`registry/packStore.ts`（`ext-packs`）持久化自定义包；`registry/packRegistry.ts` 以 Map + 串行写队列管理内置包与自定义包，禁止覆盖/删除内置包，删除后独立清理关联资产并立即通知订阅者。
- **能力与特效**：`capabilities/capabilityResolver.ts` 标准化解析 `feeds`、`events`、`effects`、`customTools` 并安全降级；`effects/effectRegistry.ts` 提供可插拔特效注册与异常隔离启停。

## 内置示例包与视图适配（`src/packs/`）

- `src/packs/builtinPacks.ts`：将现有 `gakumasuConfig.js` 与 `shinymasuConfig.js` 转换为标准 `PackManifest`（`satisfies PackManifest` 且注册时强制校验），导出 `getAppPackRegistry()` 单例。
- `src/packs/usePackView.js`：为 `NewTab.vue`、`Options.vue`、`PopPlugin.vue` 提供统一的包初始化、订阅同步、资源 URL 解析与卸载回收。
