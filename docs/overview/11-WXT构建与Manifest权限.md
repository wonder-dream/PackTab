# 11-WXT构建与Manifest权限

## 核心机制

- 使用 **WXT `^0.20.6` + `@wxt-dev/module-vue` + Vue 3 + Element Plus** 构建 Chrome MV3 与 Firefox MV2 扩展。
- `wxt.config.ts` 采用约定式入口自动生成 `manifest.json`，仅显式声明最小权限 `permissions: ['storage']`；`options_ui.open_in_tab` 通过 `entrypoints/options/index.html` 的 `<meta name="manifest.open_in_tab" content="true">` 声明。
- 已移除无业务价值的模板占位 `entrypoints/content.ts`（原注入 `*://*.google.com/*`）；`entrypoints/background.ts` 当前为占位入口。

## 关键文件

- `wxt.config.ts`：WXT 构建配置与最小权限。
- `entrypoints/options/index.html`：`open_in_tab` 元信息声明。
- `entrypoints/popup/main.ts`：注册 `ElementPlus` 与样式，保障 Popup 组件正常渲染。
- `src/env.d.ts`：声明 `*.vue` 模块类型，保证 `vue-tsc --noEmit` 零报错。
- `package.json`：提供 `dev` / `edge` / `dev:firefox` / `build` / `build:firefox` / `compile` / `test` 脚本。
