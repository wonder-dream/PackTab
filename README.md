# Pack-Driven Browser NewTab Extension Framework

一个**通用、去领域化、资源包（Resource Pack）驱动**的浏览器新标签页扩展框架（基于 WXT + Vue 3 + Element Plus，支持 Chrome MV3 / Edge / Firefox MV2）。

任何符合 **Pack Schema v1** 规范的主题资源包（动漫、游戏、偶像、摄影风景或个人合集）都可零代码放入运行；仓库内置两份标准示例资源包（`gakumasu` 与 `shinymasu`）以开箱体验。

## 核心特性

- **通用资源包 Framework（`src/framework/`）**：核心层零特定 IP 硬编码，统一通过 `PackManifest`、`ThemeItem`、`AssetRef`（`builtin | idb | url`）驱动渲染。
- **插件内可视化工作台（Pack Studio）**：在设置页直接查看内置/自定义包与 IndexedDB 占用、新建/编辑/删除自定义资源包、一键克隆内置包、上传壁纸与头像自动压缩入库。
- **标准 `.zip` 导入导出 & 远程静态源**：基于轻量 `fflate` 实现 `.zip` 资源包导出与安全导入（路径穿越拦截、ZIP Bomb 防护、图片白名单、失败精准回滚）；支持订阅任意静态 `pack-index.json`（GitHub Pages / CDN）按需下载与更新。
- **可插拔能力与优雅降级**：动态流（`feeds`）、活动信息（`events`）、氛围特效（`effects`）按资源包声明动态启停，未配置自动隐藏、零报错。
- **企业级工程质量保障**：Web Locks 跨标签页书签互斥写、白名单设置重置、异步请求取消防竞态、Vitest 自动化回归测试与 GitHub Actions CI。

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

## 制作自定义 `.zip` 资源包

1. 使用脚手架生成标准模板：
   ```bash
   npm run pack:scaffold -- my-pack
   ```
2. 在生成的目录中放入图片（推荐 WebP，仅允许 `.png/.jpg/.jpeg/.webp/.gif`）并按需修改 `manifest.json`：
   ```text
   my-pack.zip
   ├── manifest.json
   └── assets/
       ├── logo.webp
       ├── title.webp
       ├── avatars/theme-1.webp
       └── wallpapers/theme-1.webp
   ```
3. 将 `manifest.json` 与 `assets/` 打包为 `.zip`，在浏览器扩展 **设置 → 资源包工作台 → 导入 .zip 资源包** 即可立即生效。
4. 可运行 `npm run pack:audit` 体检内置资源体积与 WebP 瘦身空间。

## 托管远程资源包源

在任意静态托管服务发布 `pack-index.json` 即可在「远程资源包源」中订阅安装：

```json
{
  "schemaVersion": 1,
  "name": "My Pack Registry",
  "packs": [
    {
      "id": "my-pack",
      "name": "My Theme Pack",
      "shortName": "MyPack",
      "version": "1.0.0",
      "packUrl": "https://example.com/packs/my-pack.zip"
    }
  ]
}
```

## 项目文档

全部架构总览、技术细节、阶段流水账与决策留痕均位于 `docs/`（Obsidian 库格式），入口见 `docs/overview/01-架构.md` 与 `docs/overview/10-技术总览.md`。
