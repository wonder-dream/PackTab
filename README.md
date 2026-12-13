# PackTab — Pack-Driven Browser NewTab Extension Framework

一个**零内置资源包、通用可插拔、兼具视觉观赏性与日常生产力**的浏览器新标签页扩展框架（基于 WXT + Vue 3 + Element Plus，支持 Chrome MV3 / Edge / Firefox MV2，生产包体仅约 **2.1 MB**）。

任何符合 **Pack Schema v1** 规范的主题资源包（动漫、游戏、摄影、插画或个人合集）都可以从独立资源包仓库构建为 `.zip` 或发布远程索引源，在浏览器扩展中零代码按需安装与切换。

## 核心特性

- **零内置轻量核心**：核心仓库不含任何具体 IP 资源包，通过 `src/framework/` 统一以 `PackManifest`、`ThemeItem`、`AssetRef`（`builtin | idb | url`）驱动渲染；未安装资源包时优雅呈现默认渐变背景与完整生产力功能。
- **现代新标签页体验**：
  - **视觉可读性控制**：独立背景压暗遮罩（0%–70%）与模糊度（0–20px）调节，任意高亮壁纸下前景文字依旧清晰。
  - **时钟、问候与每日一言**：等宽无衬线大时钟（12/24 小时制、可选秒数）、时段问候语与自定义昵称、底部每日一言（支持自定义或点击切换）。
  - **胶囊搜索栏（SearchBar）**：支持 Google / 百度 / B站 / 必应 / GitHub / DuckDuckGo，支持 `/` 快捷聚焦、`Tab` 快速切换引擎与本地搜索历史下拉。
  - **快捷方式（QuickLinksGrid / Dock）**：最多 32 个快捷方式，支持居中九宫格 / 底部 Dock / 隐藏三种布局，自动为缺失或失效的 favicon 生成彩色首字母徽章，支持悬停编辑、排序与删除。
  - **待办小组件（TodoWidget）**：右下角可折叠玻璃拟态待办面板，支持跨标签页实时同步与 Web Locks 并发保护。
  - **专注模式（Zen Mode）**：按 `Alt+Z` 一键淡出全部控件沉浸欣赏壁纸与粒子特效，按 `Esc` 退出。
- **四栏设置中心 & 备份恢复**：
  - 左侧分栏导航：**外观与背景 / 布局与组件 / 资源包工作台 / 数据备份与关于**。
  - 支持一键导出/导入 JSON 备份（白名单校验 + 写入前快照与异常自动回滚 + 损坏存储拒绝静默导出）。
- **插件内可视化工作台（Pack Studio） & 标准 `.zip` / 远程源**：
  - 支持导入/导出 `.zip` 资源包（路径穿越拦截、ZIP Bomb 防护、失败回滚）、订阅远程 `pack-index.json` 静态源一键安装，以及插件内新建/编辑资源包并自动压缩入库 IndexedDB。

## 快捷键

| 快捷键 | 功能 |
|---|---|
| `/` | 聚焦搜索框 |
| `Tab` | 在搜索框内轮换搜索引擎 |
| `Alt + Z` | 切换专注模式（Zen Mode） |
| `Esc` | 退出专注模式或关闭当前弹窗/抽屉 |

## 快速开始

```bash
# 安装依赖
npm ci

# 开发模式（Chrome / Edge / Firefox）
npm run dev
npm run edge
npm run dev:firefox

# 生产构建
npm run build
npm run build:firefox

# 完整本地 CI 门禁（纯净度检查 + 单元测试 + 类型检查 + 双端构建）
npm run ci
```

## 独立仓库制作与打包 `.zip` 资源包

1. 使用脚手架生成标准资源包目录：
   ```bash
   npm run pack:scaffold -- my-pack
   ```
2. 放入图片（推荐 WebP，仅允许 `.png/.jpg/.jpeg/.webp/.gif`）并按需编辑 `manifest.json`：
   ```text
   my-pack/
   ├── manifest.json
   └── assets/
       ├── logo.webp
       ├── title.webp
       ├── avatars/theme-1.webp
       └── wallpapers/theme-1.webp
   ```
3. 一键校验并打包为标准 `.zip`：
   ```bash
   npm run pack:build -- ./my-pack ./dist/my-pack.zip
   ```
4. 在浏览器扩展 **设置 → 资源包工作台 → 导入 .zip 资源包**，或将其与 `pack-index.json` 发布到独立静态仓库（GitHub Pages / CDN）供用户远程订阅安装。

## 项目文档

全部架构总览、技术细节、阶段流水账与决策留痕均位于 `docs/`（Obsidian 库格式），入口见 `docs/overview/01-架构.md` 与 `docs/overview/10-技术总览.md`。
