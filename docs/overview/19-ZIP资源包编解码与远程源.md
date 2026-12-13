# 19-ZIP资源包编解码与远程源

## 标准 `.zip` 资源包编解码（`src/framework/pack/packCodec.ts`）

- 基于轻量库 `fflate`，标准包结构为根目录 `manifest.json` + `assets/*`。
- **导出（`exportPackToZip`）**：将 `idb` 资产与可选通过 `fetchBuiltinAsset` 提取的内置资产打入 `assets/`，包内清单自动转为 `{ type: 'archive', path }`，`url` 资产保持原样；重复资产自动去重。
- **导入（`importPackFromZip`）**：
  - 安全防线：包体上限 50MB、单文件上限 10MB、累计解压上限防 ZIP Bomb、严格拦截 `..`/绝对路径/反斜杠/控制字符与重复条目、仅放行 `.png/.jpg/.jpeg/.webp/.gif`（禁用 `.svg`/脚本）。
  - 事务回滚：写入临时独立资产 key，仅在 `upsertCustomPack` 失败时精准回滚本次新写入的 key，不误删 overwrite 场景下的旧包资产。

## 远程静态索引源（`src/framework/pack/remoteInstaller.ts`）

- 协议规范：`RemotePackIndex`（`schemaVersion: 1`、`name`、`packs: RemotePackIndexEntry[]`），任何静态托管（GitHub Pages / CDN / R2）均可作为资源包仓库。
- `fetchRemotePackIndex()` 与 `installRemotePack()` 严格校验 `http(s):` URL、非 2xx 错误、Content-Length 与流式读取体积上限、30 秒超时以及下载包 ID/版本与索引条目的一致性。
- `PackStudio.vue` 提供一键导入/导出 `.zip` 与远程源订阅弹窗，安装/更新后通过 `PACKS_CHANGE` 实时同步所有已打开标签页。
