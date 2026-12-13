# IM@S 全企划扩展 Framework 方案

## 目标

将当前仅硬编码支持 2 个企划的扩展演进为数据驱动的 **IM@S 全企划扩展 Framework（`src/framework/`）**：
- 代码层与运行时统一使用 `ProjectManifest`（Schema v1），彻底消除 `gakumasu/shinymasu` 二选一分支；
- 采用「轻量核心 + 按需下载/本地导入」解决全系列 300+ 角色立绘体积膨胀问题（当前仅 2 个企划已达 125MB）；
- 推文、Live 等外部后端能力可插拔并优雅降级；
- 支持普通用户在设置页可视化增删企划/角色，以及通过 `.imaspack.zip` 导入导出与远程源按需安装。

## 步骤

### Phase 1：Framework 核心底座与内置企划迁入
1. 建立 `src/framework/schema/`（`ProjectManifest`、`MemberManifest`、`AssetRef` 类型定义与严格校验器）。
2. 建立 `src/framework/assets/`（IndexedDB `imas-assets` Blob 存储/压缩 + `AssetUrlPool` 引用计数与统一回收）。
3. 建立 `src/framework/registry/`（内置企划适配器 + IndexedDB `imas-projects` + 统一门面 `ProjectRegistry`）。
4. 建立 `src/framework/capabilities/`（`tweets` / `live` / `group` 能力判定与降级策略）。
5. 改造 `NewTab.vue`、`Options.vue`、`PopPlugin.vue` 全部从 `ProjectRegistry` 动态读取企划与成员，企划弹窗改为动态遍历。

### Phase 2：插件内可视化「企划与角色编辑器」
1. 在 `Options.vue` 新增「企划管理」面板，支持查看内置/自定义企划及存储占用。
2. 实现自定义企划与角色的表单增删改（上传头像/立绘自动压缩入 IndexedDB、拾色器、可选组合/Twitter/外链、能力开关）。
3. 支持将内置企划一键克隆为自定义企划进行二次定制。

### Phase 3：`.imaspack.zip` 导入导出 & 远程按需仓库
1. 引入轻量无依赖 ZIP 库（`fflate`），实现标准 `.imaspack.zip` 企划包导入（含路径穿越防护、MIME/体积校验）与导出。
2. 定义远程索引 `registry-index.json` 规范并实现 `RemotePackInstaller`，支持在线按需下载、更新与卸载 765AS / CGSS / MLTD / SideM 等企划包。

### Phase 4：资源瘦身与规范文档
1. 提供内置 PNG → WebP 批量优化脚本（预期包体 125MB → ~25MB）。
2. 补齐社区企划包制作指南与 `README.md`。

## 判据

- 旧用户已存的 `currentProject`、`defaultMember`、书签、已读推文与本地图库配置零破坏迁移。
- 全仓库不再存在针对特定企划名的硬编码业务分支。
- 自定义企划在不配置 Twitter/Live 时界面无报错且优雅隐藏对应入口。
- `.imaspack.zip` 导入导出闭环可用，恶意路径/非法 MIME/超大文件被稳定拦截。
- 每个 Phase 均满足 `npm test`、`npm run compile`、`npm run build`、`npm run build:firefox` 全绿。

## 取舍

- **选择 IndexedDB Blob 而非 `localStorage` Base64**：规避 ~5MB 配额限制，支撑多企划高清立绘持久化。
- **选择分 4 阶段渐进交付而非推倒重写**：Phase 1 先完成底座与去硬编码，降低回归风险，再叠加编辑器与远程包生态。
- **暂不引入 Pinia**：Popup/Options/NewTab 属多执行上下文，统一依赖 `ProjectRegistry` + 扩展存储订阅解决跨页同步。
