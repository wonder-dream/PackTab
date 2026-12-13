# 16-推文与Live数据流及Nitter映射

## 网络客户端

- `src/utils/$axios.js` 使用 `axios.create({ baseURL: APP_CONFIG.API_BASE_URL, timeout: 15000 })` 独立实例，不污染全局 Axios 默认配置。
- `NewTab.vue` 推文请求（`getTwitterContent`）与 `LiveModal.vue`（`fetchLive`）均接入 `AbortController` + 递增请求序号，支持切换企划或关闭弹窗时取消在途请求并丢弃过期响应。
- 切换企划时立即清空旧企划推文、筛选态与未读标记，避免加载期间短暂残留旧数据。
- `LiveModal.vue` 统一使用 `$axios` 与 `APP_CONFIG.ASOBI_TICKET_BOOTS`，明确区分加载中、加载失败与空数据状态。

## 推文内容与图片映射

- `getImageUrl()`（`src/utils/util.js`）改用 `new URL()` 精确解析 `hostname`、`pathname` 与 `search`，将 Nitter `/pic/` 下的 `media/`、`card_img/`（升级 `name=orig`）、`amplify_video_thumb/`、`img/` 映射到 `https://pbs.twimg.com`。
- `convertLinks()` 先对 `&`、`<`、`>`、`"`、`'` 做 HTML 实体转义，移除引用推文链接，再为 `http(s)` 链接与话题标签生成带 `rel="noopener noreferrer"` 的外链。
- 未读状态按 `lastReadTweetId:<project>` 分企划以纯字符串存取比较。
