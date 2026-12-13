# 通用资源包浏览器插件 Framework 方案

## 目标

将当前项目升级为一个**完全通用的、资源包驱动的浏览器新标签页插件 Framework（`src/framework/`）**：
- **彻底去领域化**：核心引擎不包含任何特定 IP（如《偶像大师》）的硬编码概念，任何符合规范的**资源包（Resource Pack）**（动漫/游戏/偶像/摄影/极简主题等）均可零代码放入运行。
- **双使用模式**：
  1. **开发者/二创发行模式**：按标准目录规范在 `packs/` 下放入任意资源包，即可构建出专属主题浏览器扩展；
  2. **终端用户运行时模式**：在扩展内通过表单可视化创建/编辑资源包与主题项，一键导入/导出标准 `.zip` 资源包，或订阅远程静态索引源按需下载安装。
- **轻量核心 + 按需资源**：通过统一 `AssetRef` + IndexedDB Blob 存储与引用计数 URL 池，解决多资源包立绘/壁纸体积膨胀问题（当前仅 2 个示例包 PNG 已 125MB）。
- **模块与能力可插拔**：动态流（Feeds）、活动卡片（Events）、氛围特效（Effects）、快捷外链全部声明式配置，未配置即自动优雅隐藏，零报错。
- **现有内容无缝迁入**：现有的 `学マス (gakumasu)` 与 `シャニマス (shinymasu)` 作为两份标准**内置示例资源包**迁入新框架，旧用户本地数据零破坏兼容。

## 核心数据契约（Pack Schema v1）

- **`PackManifest`**：`schemaVersion: 1`、`id`、`source ('builtin' | 'local' | 'remote')`、`name`、`shortName`、`version`、`author?`、`description?`、`assets: { logo, title }`、`defaultThemeId`、`themes: ThemeItem[]`、`capabilities: { feeds?, events?, effects?, customTools? }`。
- **`ThemeItem`**（泛化原 Member）：`id`、`displayName`、`color`、`group?`、`avatar: AssetRef`、`wallpaper: AssetRef`、`link?`、`feedKey?`、`meta?`。
- **`AssetRef`**：`{ type: 'builtin', path }` | `{ type: 'idb', key }` | `{ type: 'url', url }`。

## 步骤

### Phase 1：Framework 核心底座与内置包适配
1. 建立 `src/framework/` 纯核心层（不耦合特定 IP 与具体页面）：
   - `schema/`：`PackManifest`、`ThemeItem`、`AssetRef` 类型定义与严格运行时校验器（ID/颜色/协议白名单/防路径穿越）。
   - `assets/`：`AssetStore`（IndexedDB `ext-pack-assets` Blob 存储与自动压缩）+ `AssetUrlPool`（引用计数与统一回收）。
   - `registry/`：`PackStore`（IndexedDB `ext-packs`）+ `PackRegistry`（合并内置包与用户包、CRUD、跨页同步与订阅）。
   - `capabilities/`：可插拔能力解析器（`feeds`、`events`、`effects`、`customTools` 判定与降级）。
   - `effects/`：特效插件注册表（将现有 `flower.js` 封装为内置 `sakura` 特效插件，支持后续扩展飘雪/粒子等）。
2. 将 `gakumasuConfig.js` 与 `shinymasuConfig.js` 适配为两份标准内置 `PackManifest`（保留旧存储键映射以零破坏兼容）。
3. 改造 `NewTab.vue`、`Options.vue`、`PopPlugin.vue` 彻底移除特定企划硬编码，全部由 `PackRegistry` 与 `Capabilities` 驱动渲染。

### Phase 2：插件内可视化「资源包工作台（Pack Studio）」
1. 在 `Options.vue` 新增「资源包管理」面板：浏览已安装资源包、切换/管理默认包、查看 IndexedDB 占用空间。
2. 支持新建/编辑/删除本地资源包及主题项（上传壁纸/头像自动压缩入 IndexedDB、主题色拾色器、分组标签、可选外链与能力开关）。
3. 支持一键克隆内置资源包进行二次定制。

### Phase 3：标准 `.zip` 资源包导入导出 & 远程索引源
1. 接入轻量无依赖 ZIP 库（`fflate`），实现标准资源包（`manifest.json` + `assets/*`）一键导入（含 Schema 校验、路径穿越拦截、MIME 与体积限制）与导出分享。
2. 定义静态远程索引 `pack-index.json` 规范与 `RemotePackInstaller`，支持用户配置任意静态托管源（GitHub Pages / CDN）按需下载、更新或卸载资源包。

### Phase 4：体积瘦身与 Framework 开发者文档
1. 提供 PNG → WebP 批量优化工具脚本，大幅缩减内置示例包体积。
2. 编写面向开发者的《Framework 二次开发与资源包规范指南》及 `README.md`。

## 判据

- `src/framework/` 目录下零任何特定 IP（如 `gakumasu`、`shinymasu`、`imas`）业务逻辑硬编码。
- 放入任意符合 Schema v1 的全新主题资源包（如纯风景包、二次元包、个人相册包），无需改一行代码即可在 NewTab / Options / Popup 完整运行。
- 未配置 `feeds` / `events` 的资源包自动隐藏动态抽屉与活动入口，不发起无效网络请求。
- 旧用户已存的 `currentProject`、`defaultMember`、书签、已读记录与本地图库无缝兼容。
- 每个 Phase 均满足 `npm test`、`npm run compile`、`npm run build`、`npm run build:firefox` 全绿。

## 取舍

- **泛化命名而非绑定单一 IP**：对外契约采用 `Pack` / `Theme` / `Feeds` / `Events` / `Effects`，内置示例包通过适配器映射，确保框架具备通用复用价值。
- **IndexedDB Blob + 引用计数 URL 池**：彻底摆脱 `localStorage` ~5MB 限制并防止 ObjectURL 泄漏。
- **不引入重型状态框架**：利用 `PackRegistry` + 扩展原生存储事件解决跨上下文同步，保持扩展包体轻量。

## 对应日志

- [[26-12-13-15-通用资源包Framework底座与三页面接入]]
- [[26-12-13-15-PackStudio可视化工作台与资产压缩]]
- [[26-12-13-15-ZIP资源包导入导出与远程源安装]]
- [[26-12-13-15-Phase4工具链与文档闭环]]
