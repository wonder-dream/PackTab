<template>
  <div class="mainStyle" :style="mainStyle" :class="{ 'has-dock': showDock, 'has-custom-bg': !!backgroundOverride, 'zen-mode': zenMode }">
    <div class="background-dim" aria-hidden="true"></div>
    <!-- 顶部导航栏（左Logo/右按钮固定，中间可滚动） -->
    <el-menu v-if="currentPack" mode="horizontal" :style="menuStyle" :ellipsis="false">
      <!-- 官方Logo（固定） -->
      <el-menu-item v-if="currentPack?.assets?.title" index="logo" @click="openMemberLink(0)">
        <img
            style="max-height: 100%; height: auto; width: auto;"
            :src="assetUrl(currentPack?.assets.title)"
            draggable="false"
        />
      </el-menu-item>

      <!-- 中间可滚动成员区域 -->
      <div class="nav-scroll" ref="navScroll" @wheel.prevent="onNavWheel">
        <div class="nav-members">
      <el-menu-item
          v-for="(member, index) in members"
          :key="member.name"
          :index="String(index + 1)"
          @click="openMemberLink(index + 1)"
      >
            <el-avatar :src="assetUrl(member.avatar)" @dragstart.prevent/>
      </el-menu-item>
        </div>
      </div>

      <!-- 成员动态按钮（固定） -->
      <el-menu-item v-if="capabilities.feeds.enabled" index="memberTwitterContent" style="margin-left: auto" @click="openMemberDrawer">
        <el-button type="primary" plain round>
          成员动态
          <span v-if="hasUnreadTweets" class="unread-badge"></span>
        </el-button>
      </el-menu-item>
    </el-menu>
    
    <main class="dashboard" :inert="zenMode">
      <section class="home-stack" aria-label="新标签页">
        <div v-if="showTimeDisplay || home.showGreeting" class="clock-block">
          <template v-if="showTimeDisplay">
            <div class="calendar">{{ currentTime.date }}</div>
            <time class="clock" :class="{ detailed: home.clockShowSeconds }">
              {{ currentTime.time }}<small v-if="currentTime.period">{{ currentTime.period }}</small>
            </time>
          </template>
          <div v-if="home.showGreeting" class="greeting">{{ currentTime.greeting }}{{ home.userName ? `，${home.userName}` : '' }}</div>
        </div>
        <SearchBar v-if="showSearchBox" ref="searchBar" :current-engine="searchEngines[searchIconIndex].name"
          :size="searchBoxSize" :utils-image-url="APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL"
          @update:current-engine="selectSearchEngine" />
        <QuickLinksGrid v-if="home.quickLinksLayout === 'grid'" :bookmarks="bookmarks" :max-bookmarks="maxBookmarks"
          @open-add="$refs.bookmarkManager.openAddBookmarkDialog()"
          @edit-bookmark="$refs.bookmarkManager.openAddBookmarkDialog($event)"
          @delete-bookmark="confirmDelete" @reorder-bookmark="$refs.bookmarkManager.moveBookmark($event)" />
      </section>
      <p v-if="home.showDailyQuote" class="daily-quote" :class="{ clickable: !home.customQuote }"
        :title="home.customQuote ? '' : '点击换一句'" @click="cycleDailyQuote">{{ home.customQuote || currentTime.quote }}</p>
    </main>
    <TodoWidget :visible="home.showTodoWidget && !zenMode" />
    <button v-if="zenMode" class="zen-exit-pill" @click="zenMode = false" title="退出专注模式 (Esc / Alt+Z)">
      退出专注模式 (Esc)
    </button>
    <!-- 推文抽屉 -->
    <el-drawer
        v-if="capabilities.feeds.enabled"
        v-model="memberDrawerVisible"
        direction="rtl"
        size="600px"
        :append-to-body="true"
        :header-style="{ 
          padding: '20px 24px', 
          fontSize: '20px', 
          fontWeight: '600',
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          color: '#fff',
          textShadow: '0 2px 4px rgba(0,0,0,0.3)',
          borderBottom: '1px solid rgba(255,255,255,0.1)'
        }"
        :body-style="{ 
          padding: '0',
          background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)',
          minHeight: '100vh'
        }"
    >
      <!-- 顶部分割线 -->
      <div class="drawer-divider"></div>
      
      <!-- 成员筛选器 -->
      <div class="member-filter-container">
        <div class="member-filter-grid">
          <div
              v-for="member in members"
              :key="member.name"
              @click="toggleMemberFilter(member.name)"
              class="member-filter-item"
              :class="{ 'active': selectedFilterMember === member.name }"
              :title="selectedFilterMember === member.name ? '点击显示全部推文' : `点击只显示 @${member.memberName} 的推文`"
          >
            <el-avatar
                :src="assetUrl(member.avatar)"
                class="member-avatar"
                :style="{ width: '38px', height: '38px' }"
                @dragstart.prevent
            />
            <div class="member-name">{{ member.memberName }}</div>
          </div>
        </div>
      </div>

      <!-- 空状态提示 -->
      <div v-if="filteredTwitterContent.length === 0" class="empty-state">
        <div class="empty-icon">📱</div>
        <div v-if="twitterContent.length === 0" class="empty-text">暂无推文数据</div>
        <div v-else-if="selectedFilterMember" class="empty-text">@{{ selectedFilterMember }} 暂无推文</div>
        <div v-else class="empty-text">暂无推文数据</div>
      </div>
      
      <!-- 推文列表 -->
      <div class="tweet-list">
      <div
            v-for="(tweet, index) in filteredTwitterContent"
            :key="index"
            class="tweet-card"
            :class="{ 'first-tweet': index === 0 }"
      >
          <!-- 推文头部 -->
          <div class="tweet-header">
          <el-avatar
              :src="getTweetAvatar(tweet.member)"
              draggable="false"
              @dragstart.prevent
                class="tweet-avatar"
                @click="openMemberTwitterPage(tweet.member)"
                :title="`点击访问 @${tweet.member} 的推特主页`"
          />
            <div class="tweet-user-info">
              <div class="tweet-username">
              @{{ tweet.member }}
                <span v-if="tweet.source_user && tweet.source_user !== tweet.member"
                      class="tweet-source">
                  (来自 @{{ tweet.source_user }})
                </span>
            </div>
              <div class="tweet-time">
              {{ formatDate(tweet.created_at) }}
            </div>
          </div>
        </div>

          <!-- 推文内容 -->
          <div class="tweet-content" v-html="convertLinks(tweet.text)"></div>

          <!-- 推文来源信息 -->
          <div v-if="tweet.source_user && tweet.source_user !== tweet.member"
               class="tweet-source-info">
            此推文来自 
            <strong @click="openMemberTwitterPage(tweet.source_user)">@{{ tweet.source_user }}</strong> 
            的时间线
          </div>

          <!-- 图片显示 -->
          <div v-if="tweet.media && tweet.media.length > 0" class="tweet-media">
            <div v-for="(img, i) in tweet.media" :key="i" class="tweet-image-container">
              <img
                  v-if="!imageLoadErrors[`${tweet.id}-${i}`]"
              :src="getImageUrl(img)"
                  :alt="`图片 ${i + 1}`"
                  loading="lazy"
                  class="tweet-image"
                  draggable="false"
                  @error="handleImageError(tweet.id, i)"
                  @load="handleImageLoad(tweet.id, i)"
              />
            </div>
        </div>

          <!-- 推文操作 -->
          <div class="tweet-actions">
          <a
              :href="`https://x.com/${tweet.member}/status/${tweet.id}`"
              target="_blank"
              rel="noopener noreferrer"
                class="tweet-link"
          >
            打开推文
          </a>
            <span v-if="tweet.source_user && tweet.source_user !== tweet.member"
                  class="tweet-original">
              原始推文
            </span>
          </div>
        </div>
        </div>

      <!-- 筛选状态提示 -->
      <div v-if="selectedFilterMember && filteredTwitterContent.length > 0" class="filter-status">
        <div class="filter-info">
          当前显示：@{{ getTwitterByMemberName(selectedFilterMember) || selectedFilterMember }} 的推文 (共 {{ filteredTwitterContent.length }} 条)
        </div>
        <el-button
            type="primary"
            size="small"
            @click="filterByMember(null)"
            class="clear-filter-btn"
        >
          显示全部
        </el-button>
      </div>
    </el-drawer>
    
    <!-- 工具箱按钮 -->
    <div class="corner-tools" :inert="zenMode">
      <button v-if="showToolbarButton" title="工具箱" @click="toolbarDialogVisible = true">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /></svg>
      </button>
      <button title="专注模式 (Alt+Z)" @click="toggleZenMode">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.8"/></svg>
      </button>
      <button title="个性化设置" @click="openOptionsPage">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5m5 0h8M3 17h9m5 0h4"/><circle cx="10.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></svg>
      </button>
    </div>
    
    <!-- 自定义工具栏模态框（提取为组件） -->
    <ToolbarModal
      :visible="toolbarDialogVisible"
      :background-style="toolbarBackgroundStyle"
      :items="toolbarItems"
      @close="closeToolbar"
      @item-click="handleToolbarClick"
    />

    <!-- 企划选择弹窗 -->
    <div v-if="projectDialogVisible" class="project-modal" @click="closeProjectDialog">
      <div class="project-modal-content" :style="toolbarBackgroundStyle" @click.stop>
        <div class="project-header">
          <button class="project-back-btn" @click.stop="goBackToToolbarFromProject" title="返回工具箱">
            <img :src="APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'back.png'" alt="返回" class="back-icon" draggable="false" />
          </button>
                  </div>
        <div v-if="allPacks.length" class="project-grid">
          <div v-for="pack in allPacks" :key="pack.id" class="project-item"
               :class="{ active: currentProject === pack.id }" @click="chooseProject(pack.id)">
            <img :src="assetUrl(pack.assets.logo)" :alt="pack.shortName || pack.name" class="project-logo" draggable="false" />
            <span class="project-name">{{ pack.shortName || pack.name }}</span>
          </div>
        </div>
        <el-empty v-else class="project-empty" description="暂未安装任何资源包，请前往设置" :image-size="80">
          <p class="project-empty-hint">导入本地 .zip 资源包，或订阅远程资源包源后再切换企划。</p>
          <el-button type="primary" plain @click="openOptionsPage">打开设置页</el-button>
        </el-empty>
      </div>
    </div>
            
    <!-- 书签管理模态框（组件） -->
    <BookmarkManager
      ref="bookmarkManager"
      :visible="bookmarkDialogVisible"
      :background-style="bookmarkBackgroundStyle"
      @bookmarks-updated="bookmarks = $event"
      @close="closeBookmarkDialog"
      @back="goBackToToolbar"
    />
    
    
    
    <!-- Live信息模态框（组件） -->
    <LiveModal v-if="capabilities.events.enabled"
      :visible="liveDialogVisible"
      :background-style="liveBackgroundStyle"
      @close="closeLiveDialog"
      @back="goBackToToolbarFromLive"
    />

    <!-- 版本更新信息模态框（与其他模态一致的毛玻璃风格） -->
    <div v-if="versionDialogVisible" class="gallery-modal" @click="closeVersionModal">
      <div class="gallery-modal-content" :style="toolbarBackgroundStyle" @click.stop>
        <div class="gallery-header">
          <button class="gallery-back-btn" @click.stop="() => { closeVersionModal(); toolbarDialogVisible = true; }" title="回到工具箱">
            <img :src="APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'back.png'" alt="返回" class="back-icon" draggable="false" />
          </button>
          <h2 class="gallery-title-header">版本更新信息</h2>
          <button class="gallery-close-btn" @click="closeVersionModal">×</button>
        </div>
        <div class="version-body">
          <div class="version-card">
            <pre class="version-pre">{{ versionText }}</pre>
          </div>
        </div>
      </div>
    </div>

      <!-- 本地图库模态框（与其它模态一致的毛玻璃风格） -->
      <div v-if="localGalleryDialogVisible" class="gallery-modal" @click="closeLocalGalleryDialog">
        <div class="gallery-modal-content" :style="toolbarBackgroundStyle" @click.stop>
          <div class="gallery-header">
            <button class="gallery-back-btn" @click.stop="goBackToToolbarFromGallery" title="回到工具箱">
              <img :src="APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'back.png'" alt="返回" class="back-icon" draggable="false" />
          </button>
            <h2 class="gallery-title-header">本地图库</h2>
            <button class="gallery-close-btn" @click="closeLocalGalleryDialog">×</button>
        </div>
          <div class="gallery-body">
            <div class="gallery-actions">
              <el-button size="small" type="primary" plain @click.stop="chooseGalleryFolder">{{ galleryDirHandle ? '重新选择' : '选择文件夹' }}</el-button>
          </div>
            <div v-if="localGalleryImages.length > 0" class="gallery-grid">
              <div v-if="localGalleryBgUrl" class="gallery-item gallery-current-tile" @click="cancelLocalGalleryBackground" :title="'取消设为背景'">
                <img :src="localGalleryBgUrl" class="gallery-image" draggable="false" />
                <div class="gallery-badge">当前设置本地背景图</div>
              </div>
              <div v-for="(img, idx) in localGalleryImages" :key="img.id || idx" class="gallery-item" @click="setLocalGalleryBackground(img)" :title="'设为背景图'">
                <img :src="img.url || img" class="gallery-image" draggable="false" />
                </div>
              </div>
            <div v-else class="gallery-empty">未发现图片，请点击上方"选择文件夹"导入本地图片。</div>
        </div>
      </div>
    </div>
    
    <!-- 底部横向书签栏（组件） -->
    <BottomBookmarkBar
      v-if="showDock"
      @open-add="$refs.bookmarkManager.openAddBookmarkDialog()"
      :bookmarks="bookmarks"
    />
    
  </div>
</template>
<!--*****************************************************************************************************************-->
<script>
import $axios from '/src/utils/$axios.js'
import { APP_CONFIG, searchEngines, DAILY_QUOTES, QUICK_LINKS_LAYOUTS } from '/src/utils/appConfig.js'
import { MAX_BOOKMARKS } from '/src/utils/bookmarkStore.js'
import SearchBar from '/components/SearchBar.vue'
import QuickLinksGrid from '/components/QuickLinksGrid.vue'
import TodoWidget from '/components/TodoWidget.vue'
import { usePackView } from '/src/packs/usePackView.js'
import { resolveCapabilities, createDefaultEffectRegistry } from '/src/framework/index'
import ToolbarModal from '/components/ToolbarModal.vue'
import BookmarkManager from '/components/BookmarkManager.vue'
import LiveModal from '/components/LiveModal.vue'
import BottomBookmarkBar from '/components/BottomBookmarkBar.vue'
import { 
  hexToRgb, toRgba, getMemberDisplayName,
  formatDate, convertLinks, getImageUrl, isCardImgUrl,
  parseBooleanSetting, normalizeProject, getDefaultMemberByProject,
  storage, notifyNewTab
} from '/src/utils/util.js'

const homeKeys = ['BG_DIM_OPACITY', 'BG_BLUR_PX', 'CLOCK_24H', 'CLOCK_SHOW_SECONDS',
  'SHOW_GREETING', 'USER_NAME', 'QUICK_LINKS_LAYOUT', 'SHOW_TODO_WIDGET', 'SHOW_DAILY_QUOTE', 'CUSTOM_QUOTE'];

// 初始化、storage 事件和扩展消息使用同一份白名单，不接受企划字段。
function homeSettings(payload) {
  const settings = {};
  for (const name of homeKeys) {
    const key = APP_CONFIG.STORAGE_KEYS[name];
    if (payload && payload[key] === undefined) continue;
    const fallback = APP_CONFIG.DEFAULTS[name];
    const raw = payload ? payload[key] : storage.getString(key);
    if (typeof fallback === 'boolean') settings[key] = parseBooleanSetting(raw, fallback);
    else if (typeof fallback === 'number') {
      const value = raw == null || String(raw).trim() === '' ? fallback : Number(raw);
      settings[key] = Number.isFinite(value) ? Math.min(name === 'BG_DIM_OPACITY' ? 1 : 40, Math.max(0, value)) : fallback;
    } else if (name === 'QUICK_LINKS_LAYOUT') {
      settings[key] = QUICK_LINKS_LAYOUTS.some(layout => layout.name === raw) ? raw : fallback;
    } else settings[key] = String(raw ?? fallback).trim();
  }
  return settings;
}

export default {
  name: "NewTab",
  components: { SearchBar, QuickLinksGrid, TodoWidget, ToolbarModal, BookmarkManager, LiveModal, BottomBookmarkBar },
  setup() {
    const { selectedMember, ...view } = usePackView({ includeLogos: true });
    return { ...view, selectMember: selectedMember, effectRegistry: createDefaultEffectRegistry() };
  },
  data() {
    const savedEngine = storage.get(APP_CONFIG.STORAGE_KEYS.DEFAULT_SEARCH_ENGINE) || APP_CONFIG.DEFAULTS.SEARCH_ENGINE;
    const engineIndex = searchEngines.findIndex(engine => engine.name === savedEngine);
    return {
      
      // 搜索相关
      searchIconIndex: engineIndex !== -1 ? engineIndex : 0,
      home: homeSettings(),
      maxBookmarks: MAX_BOOKMARKS,
      
      // 时间相关
      currentTime: { time: '', date: '' },
      timeInterval: null,
      
      // 推文相关
      twitterContent: [],
      memberDrawerVisible: false,
      selectedFilterMember: null,
      filteredTwitterContent: [],
      imageLoadErrors: {},
      twitterRequestSeq: 0,
      twitterAbortController: null,
      localStorageListener: null,
      chromeMessageListener: null,
      chromeStorageListener: null,
      customBgUrl: storage.get(APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL) || null,
      localGalleryBgUrl: null, // 将在 mounted 中按文件信息按需恢复
      localGalleryBgObjectUrl: null, // 独立追踪背景 Blob URL 生命周期
      hasUnreadTweets: false, // 是否有未读推文
      
      // 界面显示控制
      zenMode: window.location.hash === '#zen',
      quoteOffset: 0,
      showTimeDisplay: parseBooleanSetting(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_TIME_DISPLAY), APP_CONFIG.DEFAULTS.SHOW_TIME_DISPLAY),
      showSearchBox: parseBooleanSetting(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_SEARCH_BOX), APP_CONFIG.DEFAULTS.SHOW_SEARCH_BOX),
      searchBoxSize: storage.get(APP_CONFIG.STORAGE_KEYS.SEARCH_BOX_SIZE) || APP_CONFIG.DEFAULTS.SEARCH_BOX_SIZE,
      showBottomBookmarkBar: parseBooleanSetting(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_BOTTOM_BOOKMARK_BAR), APP_CONFIG.DEFAULTS.SHOW_BOTTOM_BOOKMARK_BAR),
      showToolbarButton: parseBooleanSetting(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_TOOLBAR_BUTTON), APP_CONFIG.DEFAULTS.SHOW_TOOLBAR_BUTTON),
      // 樱花特效
      showSakura: false,
      
      // 工具栏相关
      toolbarDialogVisible: false,
      // 书签管理相关
      bookmarkDialogVisible: false,
      bookmarks: [], // 存储用户的书签
      // Live信息相关
      liveDialogVisible: false,
      // 本地图库相关
      localGalleryDialogVisible: false,
      localGalleryImages: [],
      galleryObjectUrls: [],
      galleryDb: null,
      galleryDirHandle: null,
      galleryLoadingPromise: null,
      galleryScanSeq: 0,
      galleryBgRequestSeq: 0,
      isUnmounted: false,
      // 版本更新信息
      versionDialogVisible: false,
      versionText: '',
      versionInfo: null,
      // 企划选择弹窗
      projectDialogVisible: false,
      baseToolbarItems: [
        { id: 1, action: 'bookmark', title: '书签', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'collect.png' },
        { id: 2, action: 'live', title: 'イベント·ライブ', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'Live.png' },
        { id: 3, action: 'project', title: '切换企划', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'changeProject.png' },
        { id: 4, action: 'gallery', title: '本地图库', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'gallery.png' },
        { id: 5, action: 'version', title: '版本更新信息', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'versionUpdate.png' },
        { id: 6, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' },
        { id: 7, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' },
        { id: 8, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' },
        { id: 9, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' },
        { id: 10, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' },
        { id: 11, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' },
        { id: 12, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' },
        { id: 13, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' },
        { id: 14, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' },
        { id: 15, action: 'pending', title: '機能追加予定', icon: APP_CONFIG.DEFAULTS.UTILS_IMAGE_URL+'pending.png' }
      ]
    };
  },
  methods: {
    // 工具函数封装
    hexToRgb,
    toRgba,
    getMemberDisplayName(memberName) {
      return getMemberDisplayName(memberName, this.currentProject);
    },
    formatDate,
    convertLinks,
    getImageUrl,
    isCardImgUrl,
    parseBooleanSetting,

    // 导航栏滚轮横向滚动（不改变图标尺寸，仅滚动查看）
    onNavWheel(e) {
      const el = this.$refs.navScroll;
      if (!el) return;
      const amount = 120;
      el.scrollLeft += (e.deltaY > 0 ? amount : -amount);
    },
    
    selectSearchEngine(name) {
      this.handleSearchEngineChange(name);
      storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_SEARCH_ENGINE, name);
    },
    confirmDelete(bookmark) {
      if (window.confirm(`删除快捷方式「${bookmark.title}」？`)) {
        this.$refs.bookmarkManager.deleteBookmark(bookmark.id);
      }
    },
    
    // 更新时间显示
    updateTime() {
      const now = new Date();
      const hour = now.getHours();
      const digits = n => String(n).padStart(2, '0');
      const seconds = this.home.clockShowSeconds ? `:${digits(now.getSeconds())}` : '';
      this.currentTime.time = `${digits(this.home.clock24h ? hour : (hour % 12 || 12))}:${digits(now.getMinutes())}${seconds}`;
      this.currentTime.period = this.home.clock24h ? '' : hour < 12 ? 'AM' : 'PM';
      this.currentTime.greeting = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
      const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
      if (this.currentTime.day !== day) {
        this.currentTime.day = day;
        this.currentTime.date = now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
        this.currentTime.quote = DAILY_QUOTES[day % DAILY_QUOTES.length];
      }
    },
    
    // 启动时间更新（幂等，防止重复创建定时器）
    startTimeUpdate() {
      this.stopTimeUpdate();
      if (this.isUnmounted || !(this.showTimeDisplay || this.home.showGreeting || this.home.showDailyQuote)) return;
      this.updateTime();
      const interval = this.showTimeDisplay && this.home.clockShowSeconds ? APP_CONFIG.TIME_UPDATE_INTERVAL : 60000;
      // 对齐下一秒/分钟，休眠唤醒后也重新对齐。
      this.timeInterval = setTimeout(this.startTimeUpdate, interval - Date.now() % interval);
    },
    
    // 停止时间更新
    stopTimeUpdate() {
      if (this.timeInterval) {
        clearTimeout(this.timeInterval);
        this.timeInterval = null;
      }
    },

    hasActiveOverlay() {
      return Boolean(
        this.toolbarDialogVisible ||
        this.bookmarkDialogVisible ||
        this.liveDialogVisible ||
        this.localGalleryDialogVisible ||
        this.versionDialogVisible ||
        this.projectDialogVisible ||
        this.memberDrawerVisible ||
        this.$refs.bookmarkManager?.hasOpenAddDialog?.()
      );
    },
    
    toggleZenMode() {
      if (!this.zenMode) document.activeElement?.blur?.();
      this.zenMode = !this.zenMode;
    },

    // 键盘事件处理（避免拦截输入法组合态、弹窗或其他表单交互）
    keyDown(e) {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!e.repeat && e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        this.toggleZenMode();
        return;
      }
      if (e.key === 'Escape') {
        if (this.zenMode) {
          this.zenMode = false;
          return;
        }
        if (this.toolbarDialogVisible) this.closeToolbar();
        else if (this.projectDialogVisible) this.closeProjectDialog();
        else if (this.bookmarkDialogVisible) this.closeBookmarkDialog();
        else if (this.liveDialogVisible) this.closeLiveDialog();
        else if (this.localGalleryDialogVisible) this.closeLocalGalleryDialog();
        else if (this.versionDialogVisible) this.closeVersionModal();
        else if (this.memberDrawerVisible) this.memberDrawerVisible = false;
        return;
      }
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey ||
          this.zenMode || !this.showSearchBox || this.hasActiveOverlay()) return;
      const active = document.activeElement;
      if (active?.isContentEditable || active?.matches('input, textarea, select, [role="textbox"]')) return;
      e.preventDefault();
      this.$refs.searchBar?.focusInput();
    },

    cycleDailyQuote() {
      if (this.home.customQuote || !DAILY_QUOTES.length) return;
      this.quoteOffset = (this.quoteOffset + 1) % DAILY_QUOTES.length;
      const day = Math.floor(Date.now() / 86400000);
      this.currentTime.quote = DAILY_QUOTES[(day + this.quoteOffset) % DAILY_QUOTES.length];
    },
    
    // 打开成员推特链接
    openMemberLink(index) {
      if (index === 0) {
        const url = this.capabilities.feeds.officialLink;
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        const link = this.members[index - 1]?.link;
        if (link) window.open(link, '_blank', 'noopener,noreferrer');
      }
    },
    getTweetAvatar(memberTwitter) {
      const target = this.members.find(m => m.twitter && m.twitter.toLowerCase() === (memberTwitter || '').toLowerCase());
      return this.assetUrl(target?.avatar);
    },

    abortPendingTwitterRequest() {
      if (this.twitterAbortController) {
        this.twitterAbortController.abort();
        this.twitterAbortController = null;
      }
    },
    
    // 获取推文数据（按当前企划成员过滤，带请求取消与序号校验防止企划切换竞态）
    async getTwitterContent() {
      this.abortPendingTwitterRequest();
      const requestSeq = ++this.twitterRequestSeq;
      const requestProject = this.currentProject;
      const { enabled, endpoint } = this.capabilities.feeds;
      if (this.isUnmounted || !enabled || !endpoint) return;
      const controller = new AbortController();
      this.twitterAbortController = controller;

      try {
        const payload = { members: (this.members || []).map(m => (m.twitter || '').toLowerCase()).filter(Boolean) };
        const res = await $axios.post(endpoint, payload, {
          signal: controller.signal
        });
        // 丢弃过期请求或已切换企划的响应
        if (requestSeq !== this.twitterRequestSeq || requestProject !== this.currentProject) {
          return;
        }
        this.twitterContent = Array.isArray(res.data) ? res.data : [];
        // 先按企划过滤，再清除成员筛选
        this.filterTweetsByCurrentProject();
        this.selectedFilterMember = null;
        // 检查是否有未读推文
        this.checkUnreadTweets();
      } catch (err) {
        if (requestSeq !== this.twitterRequestSeq || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
          return;
        }
        console.error('获取推文数据失败:', err);
        this.twitterContent = [];
        this.filteredTwitterContent = [];
      } finally {
        if (requestSeq === this.twitterRequestSeq) {
          this.twitterAbortController = null;
        }
      }
    },
    
    
    // 基于当前企划过滤推文
    filterTweetsByCurrentProject() {
      const currentTwSet = new Set((this.members || []).map(m => (m.twitter || '').toLowerCase()));
      this.filteredTwitterContent = (this.twitterContent || []).filter(t => currentTwSet.has((t.member || '').toLowerCase()));
    },

    // 按成员筛选推文（在当前企划集合内再筛选）
    filterByMember(memberName) {
      this.selectedFilterMember = memberName;
      // 先限定为当前企划
      this.filterTweetsByCurrentProject();
      if (memberName) {
        const target = (this.members || []).find(m => m.name === memberName);
        if (target && target.twitter) {
          const tw = (target.twitter || '').toLowerCase();
          this.filteredTwitterContent = this.filteredTwitterContent.filter(t => (t.member || '').toLowerCase() === tw);
        } else {
          this.filteredTwitterContent = [];
        }
      }
    },

    // 获取成员 name 对应的 twitter（仅当前企划）
    getTwitterByMemberName(memberName) {
      const target = (this.members || []).find(m => m.name === memberName);
      return target?.twitter || '';
    },
    
    // 切换成员筛选状态
    toggleMemberFilter(memberName) {
      if (this.selectedFilterMember === memberName) {
        this.filterByMember(null);
      } else {
        this.filterByMember(memberName);
      }
    },
    
    // 处理图片加载失败
    handleImageError(tweetId, index) {
      this.imageLoadErrors[`${tweetId}-${index}`] = true;
    },
    
    // 处理图片加载成功
    handleImageLoad(tweetId, index) {
      delete this.imageLoadErrors[`${tweetId}-${index}`];
    },
    
    // 打开成员推特主页
    openMemberTwitterPage(memberTwitter) {
      if (memberTwitter) {
        window.open(`https://x.com/${encodeURIComponent(memberTwitter)}`, '_blank', 'noopener,noreferrer');
      }
    },
    // 设置统一跨页面状态变更监听器
    setupSettingsChangeListener() {
      const localStorageListener = (e) => {
        if (homeKeys.some(name => APP_CONFIG.STORAGE_KEYS[name] === e.key)) {
          this.handleSettingsChange({ [e.key]: storage.getString(e.key) });
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT) {
          this.handleProjectSync(storage.getString(e.key), storage.getString(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER));
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER) {
          this.handleThemeChange(storage.getString(e.key) || this.getDefaultMember(), false);
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.DEFAULT_SEARCH_ENGINE) {
          this.handleSearchEngineChange(e.newValue || APP_CONFIG.DEFAULTS.SEARCH_ENGINE);
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL) {
          this.handleCustomBgChange(e.newValue);
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.SHOW_TIME_DISPLAY) {
          this.handleTimeDisplayChange(e.newValue);
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.SHOW_SEARCH_BOX) {
          this.handleSearchBoxChange(e.newValue);
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.SEARCH_BOX_SIZE) {
          this.handleSearchBoxSizeChange(e.newValue);
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.SHOW_BOTTOM_BOOKMARK_BAR) {
          this.handleBottomBookmarkBarChange(e.newValue);
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.SHOW_TOOLBAR_BUTTON) {
          this.handleToolbarButtonChange(e.newValue);
        } else if (e.key === APP_CONFIG.STORAGE_KEYS.SHOW_SAKURA) {
          this.handleSakuraChange(e.newValue);
        }
      };
      window.addEventListener('storage', localStorageListener);
      this.localStorageListener = localStorageListener;
      
      // 监听 Chrome 扩展消息（严格隔离职责：仅 PROJECT_CHANGE 可切换企划，THEME_CHANGE 必须校验所属企划）
      if (typeof chrome !== 'undefined' && chrome?.runtime?.onMessage) {
        let tabId;
        chrome.tabs?.getCurrent?.(tab => { tabId = tab?.id; });
        this.chromeMessageListener = (message, sender, respond) => {
          if (!message || !message.type) return;
          if (message.type === 'TOGGLE_ZEN') {
            // runtime 广播只允许目标标签页切换，不持久化专注状态。
            if (tabId != null && tabId === message.tabId) {
              this.zenMode = !this.zenMode;
              respond({ toggled: true });
            }
            return;
          }
          const payload = message.data || message;
          if (message.type === 'SETTINGS_CHANGE') {
            this.handleSettingsChange(payload);
          } else if (message.type === 'THEME_CHANGE') {
            if (payload.currentProject && payload.currentProject !== this.currentProject) {
              return;
            }
            if (payload.memberName) {
              this.handleThemeChange(payload.memberName, false);
            }
          } else if (message.type === 'PROJECT_CHANGE') {
            this.handleProjectSync(payload.currentProject, payload.memberName);
          }
        };
        chrome.runtime.onMessage.addListener(this.chromeMessageListener);
      }
      
      // 监听 Chrome storage 变化
      if (typeof chrome !== 'undefined' && chrome?.storage?.onChanged) {
        this.chromeStorageListener = (changes, namespace) => {
          if (namespace !== 'local') return;
          if (changes.settings_change?.newValue) {
            this.handleSettingsChange(changes.settings_change.newValue);
          }
          if (changes.theme_change?.newValue) {
            const themePayload = changes.theme_change.newValue;
            if (themePayload.memberName && (!themePayload.currentProject || themePayload.currentProject === this.currentProject)) {
              this.handleThemeChange(themePayload.memberName, false);
            }
          }
          if (changes.project_change?.newValue) {
            const projPayload = changes.project_change.newValue;
            this.handleProjectSync(projPayload.currentProject, projPayload.memberName);
          }
        };
        chrome.storage.onChanged.addListener(this.chromeStorageListener);
      }
    },

    // 跨标签页同步企划与默认成员（切换企划时立即清空旧推文状态，避免短暂残留 C-05）
    handleProjectSync(project, memberName) {
      // 两个 Chrome 通道的通知可能晚于下一次本地切换。
      const saved = storage.getString(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT);
      if (saved && project !== saved) return;
      this.currentProject = normalizeProject(project || APP_CONFIG.DEFAULTS.CURRENT_PROJECT);
      const selected = storage.getString(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER) ?? memberName;
      this.selectMember = this.members.some(m => m.name === selected) ? selected : this.currentPack?.defaultThemeId;
    },

    // 同一 ID 的清单被替换时也必须作废旧请求。
    applyPack() {
      this.twitterContent = [];
      this.filteredTwitterContent = [];
      this.selectedFilterMember = null;
      this.hasUnreadTweets = false;
      this.imageLoadErrors = {};
      if (!this.capabilities.feeds.enabled) this.memberDrawerVisible = false;
      if (!this.capabilities.events.enabled) this.liveDialogVisible = false;
      this.getTwitterContent();
      this.handleSakuraChange(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_SAKURA));
    },
    
    // 处理自定义背景图变更
    handleCustomBgChange(customBgUrl) {
      this.customBgUrl = customBgUrl && String(customBgUrl).trim() !== '' ? customBgUrl : null;
    },
    
    // 处理主题变更（完全交由 Vue computed 渲染，不再手写错误路径 DOM 样式）
    handleThemeChange(memberName, persist = true) {
      const member = this.members.find(m => m.name === memberName);
      if (!member) return;
      
      this.selectMember = memberName;
      if (persist) {
        storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER, memberName);
      }
    },
    
    // 处理搜索引擎变更
    handleSearchEngineChange(searchEngineName) {
      const engineIndex = this.searchEngines.findIndex(engine => engine.name === searchEngineName);
      if (engineIndex !== -1) {
        this.searchIconIndex = engineIndex;
      }
    },
    
    // 处理时间显示变更
    handleTimeDisplayChange(showTimeDisplay) {
      this.showTimeDisplay = parseBooleanSetting(showTimeDisplay, APP_CONFIG.DEFAULTS.SHOW_TIME_DISPLAY);
      this.startTimeUpdate();
    },
    
    // 处理搜索框变更
    handleSearchBoxChange(showSearchBox) {
      this.showSearchBox = parseBooleanSetting(showSearchBox, APP_CONFIG.DEFAULTS.SHOW_SEARCH_BOX);
    },
    
    // 处理搜索框大小变更
    handleSearchBoxSizeChange(searchBoxSize) {
      this.searchBoxSize = searchBoxSize || APP_CONFIG.DEFAULTS.SEARCH_BOX_SIZE;
    },
    
    // 处理底部书签栏显示变更
    handleBottomBookmarkBarChange(showBottomBookmarkBar) {
      this.showBottomBookmarkBar = parseBooleanSetting(showBottomBookmarkBar, APP_CONFIG.DEFAULTS.SHOW_BOTTOM_BOOKMARK_BAR);
    },

    // 处理工具箱按钮显示变更
    handleToolbarButtonChange(showToolbarButton) {
      this.showToolbarButton = parseBooleanSetting(showToolbarButton, APP_CONFIG.DEFAULTS.SHOW_TOOLBAR_BUTTON);
    },
    
    // 处理设置变更（普通设置入口严禁切换 currentProject，避免旧 Options 页回滚企划 B-02）
    handleSettingsChange(data) {
      if (!data) return;
      const patch = homeSettings(data);
      Object.assign(this.home, patch);
      if (['clock24h', 'clockShowSeconds', 'showGreeting', 'showDailyQuote'].some(key => key in patch)) {
        this.startTimeUpdate();
      }

      if (data.defaultSearchEngine) {
        this.handleSearchEngineChange(data.defaultSearchEngine);
      }
      if (data.customBgUrl !== undefined) {
        this.handleCustomBgChange(data.customBgUrl);
      }
      if (data.showTimeDisplay !== undefined) {
        this.handleTimeDisplayChange(data.showTimeDisplay);
      }
      if (data.showSearchBox !== undefined) {
        this.handleSearchBoxChange(data.showSearchBox);
      }
      if (data.searchBoxSize) {
        this.handleSearchBoxSizeChange(data.searchBoxSize);
      }
      if (data.showBottomBookmarkBar !== undefined) {
        this.handleBottomBookmarkBarChange(data.showBottomBookmarkBar);
      }
      if (data.showToolbarButton !== undefined) {
        this.handleToolbarButtonChange(data.showToolbarButton);
      }
      if (data.showSakura !== undefined) {
        this.handleSakuraChange(data.showSakura);
      }
    },
    
    // 处理文档点击事件，清除导航栏聚焦状态
    handleDocumentClick(event) {
      // 检查点击的是否是导航栏内的元素
      const menuElement = document.querySelector('.el-menu--horizontal');
      if (menuElement && !menuElement.contains(event.target)) {
        // 点击在导航栏外部，清除所有菜单项的聚焦状态
        this.clearMenuFocus();
      }
    },
    
    // 清除菜单聚焦状态
    clearMenuFocus() {
      const menuItems = document.querySelectorAll('.el-menu-item');
      menuItems.forEach(item => {
        // 移除 Element Plus 的聚焦类
        item.classList.remove('is-active');
        item.classList.remove('is-focus');
        // 移除自定义的聚焦状态
        item.blur();
      });
    },
    
    // 打开成员推文抽屉
    openMemberDrawer() {
      if (!this.capabilities.feeds.enabled) return;
      // 打开前先按当前企划过滤一次
      this.filterTweetsByCurrentProject();
      this.memberDrawerVisible = true;
      // 记录当前第一条推文ID（标记为已读）
      this.markTweetsAsRead();
    },
    
    // 检查是否有未读推文（显式按字符串比较，防止雪花 ID 精度丢失或类型不匹配）
    checkUnreadTweets() {
      if (this.filteredTwitterContent.length === 0) {
        this.hasUnreadTweets = false;
        return;
      }
      const key = this.getLastReadKey();
      const currentFirstTweetId = String(this.filteredTwitterContent[0].id ?? '');
      const lastReadTweetId = storage.getString(key);
      this.hasUnreadTweets = !lastReadTweetId || currentFirstTweetId !== lastReadTweetId;
    },
    
    // 标记推文为已读
    markTweetsAsRead() {
      if (this.filteredTwitterContent.length > 0) {
        const firstTweetId = String(this.filteredTwitterContent[0].id ?? '');
        if (firstTweetId) {
          storage.setString(this.getLastReadKey(), firstTweetId);
          this.hasUnreadTweets = false;
        }
      }
    },

    // 获取当前企划的已读存储键
    getLastReadKey() {
      return `lastReadTweetId:${this.currentProject}`;
    },
    
    // 处理工具栏点击（使用稳定 action 标识，不耦合文案）
    handleToolbarClick(item) {
      const action = item?.action;
      if (action === 'bookmark') {
        this.toolbarDialogVisible = false;
        this.bookmarkDialogVisible = true;
      } else if (action === 'live' && this.capabilities.events.enabled) {
        this.toolbarDialogVisible = false;
        this.liveDialogVisible = true;
      } else if (action === 'gallery') {
        this.toolbarDialogVisible = false;
        if (!this.localGalleryImages.length) {
          this.loadLocalGallery();
        }
        this.localGalleryDialogVisible = true;
      } else if (action === 'project') {
        this.toolbarDialogVisible = false;
        this.projectDialogVisible = true;
      } else if (action === 'version') {
        this.toolbarDialogVisible = false;
        this.openVersionModal();
      }
    },
    async fetchVersionUpdate() {
      try {
        const res = await $axios.get(APP_CONFIG.VERSION_UPDATE_ENDPOINT);
        if (res && res.data) {
          this.versionInfo = res.data;
          this.versionText = res.data.exists ? (res.data.content || '') : (res.data.message || '未找到版本更新信息');
        } else {
          this.versionText = '未获取到版本更新信息';
        }
      } catch (e) {
        this.versionText = '获取版本更新信息失败';
      }
    },
    openVersionModal() {
      this.versionDialogVisible = true;
      this.versionText = '加载中...';
      this.fetchVersionUpdate();
    },
    closeVersionModal() {
      this.versionDialogVisible = false;
    },
    // 关闭本地图库
    closeLocalGalleryDialog() {
      this.localGalleryDialogVisible = false;
    },
    // 从本地图库返回工具箱
    goBackToToolbarFromGallery() {
      this.localGalleryDialogVisible = false;
      this.toolbarDialogVisible = true;
    },
    revokeGalleryThumbnailUrls() {
      this.galleryObjectUrls.forEach((u) => {
        if (u && u !== this.localGalleryBgObjectUrl) {
          URL.revokeObjectURL(u);
        }
      });
      this.galleryObjectUrls = [];
    },
    revokeLocalGalleryBgObjectUrl() {
      if (this.localGalleryBgObjectUrl) {
        URL.revokeObjectURL(this.localGalleryBgObjectUrl);
        this.localGalleryBgObjectUrl = null;
      }
    },
    // 读取本地图库（所有目录扫描入口统一经由 scanDirectoryHandle 串行序号管理 B-04）
    async loadLocalGallery() {
      if (this.galleryLoadingPromise) {
        return this.galleryLoadingPromise;
      }
      this.galleryLoadingPromise = (async () => {
        try {
          if (this.galleryDirHandle) {
            await this.scanDirectoryHandle(this.galleryDirHandle);
            return;
          }
          const saved = await this.getSavedGalleryDirHandle();
          if (saved) {
            try {
              const perm = await saved.queryPermission?.({ mode: 'read' });
              if (perm !== 'granted') {
                const requested = await saved.requestPermission?.({ mode: 'read' });
                if (requested && requested !== 'granted') {
                  this.localGalleryImages = [];
                  return;
                }
              }
              this.galleryDirHandle = saved;
              await this.scanDirectoryHandle(saved);
            } catch (_) {
              this.localGalleryImages = [];
            }
          } else {
            this.localGalleryImages = [];
          }
        } catch (e) {
          console.error('读取本地图库失败', e);
          this.localGalleryImages = [];
        } finally {
          this.galleryLoadingPromise = null;
        }
      })();
      return this.galleryLoadingPromise;
    },
    async chooseGalleryFolder() {
      try {
        const handle = await window.showDirectoryPicker({ id: 'imasGallery', mode: 'read' });
        this.galleryDirHandle = handle;
        await this.saveGalleryDirHandle(handle);
        await this.scanDirectoryHandle(handle);
      } catch (e) { /* 用户取消 */ }
    },
    async rechooseGalleryFolder() {
      await this.chooseGalleryFolder();
    },
    // 统一目录扫描入口：独立维护局部列表 + galleryScanSeq，过期扫描自行释放局部 URL 不覆盖新目录 (B-04)
    async scanDirectoryHandle(dirHandle) {
      const scanSeq = ++this.galleryScanSeq;
      const localImages = [];
      const localUrls = [];

      const disposeLocalUrls = () => {
        localUrls.forEach((u) => {
          if (u && u !== this.localGalleryBgObjectUrl) {
            URL.revokeObjectURL(u);
          }
        });
      };

      try {
        for await (const [name, entry] of dirHandle.entries()) {
          if (scanSeq !== this.galleryScanSeq || this.isUnmounted) {
            disposeLocalUrls();
            return;
          }
          if (entry.kind === 'file' && /\.(png|jpe?g|gif|webp)$/i.test(name)) {
            try {
              const file = await entry.getFile();
              if (scanSeq !== this.galleryScanSeq || this.isUnmounted) {
                disposeLocalUrls();
                return;
              }
              const url = URL.createObjectURL(file);
              localUrls.push(url);
              localImages.push({
                id: (crypto && crypto.randomUUID) ? crypto.randomUUID() : (name + '_' + file.lastModified),
                name,
                handle: entry,
                url
              });
            } catch (_) {}
          }
        }
      } catch (e) {
        console.error('读取目录失败', e);
        disposeLocalUrls();
        return;
      }

      if (scanSeq !== this.galleryScanSeq || this.isUnmounted) {
        disposeLocalUrls();
        return;
      }

      // 最新扫描完成后原子替换，再释放旧缩略图 URL
      const prevUrls = this.galleryObjectUrls;
      this.galleryObjectUrls = localUrls;
      this.localGalleryImages = localImages;
      prevUrls.forEach((u) => {
        if (u && u !== this.localGalleryBgObjectUrl) {
          URL.revokeObjectURL(u);
        }
      });
    },
    // IndexedDB: 保存/读取目录句柄
    async openGalleryDB() {
      if (this.galleryDb) return this.galleryDb;
      this.galleryDb = await new Promise((resolve, reject) => {
        const req = indexedDB.open('imas-gallery', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('config')) db.createObjectStore('config');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this.galleryDb;
    },
    closeGalleryDB() {
      if (this.galleryDb) {
        this.galleryDb.close();
        this.galleryDb = null;
      }
    },
    async saveGalleryDirHandle(handle) {
      const db = await this.openGalleryDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('config', 'readwrite');
        tx.objectStore('config').put(handle, 'directoryHandle');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
    async getSavedGalleryDirHandle() {
      const db = await this.openGalleryDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('config', 'readonly');
        const req = tx.objectStore('config').get('directoryHandle');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    },
    // 设置本地图库图片为背景图：请求序号 + 先准备后提交 + 成功后回收旧资源 (B-03)
    async setLocalGalleryBackground(img) {
      const fallbackUrl = typeof img === 'string' ? img : (img && img.url);
      if (!fallbackUrl) return;
      const reqSeq = ++this.galleryBgRequestSeq;
      let createdObjectUrl = null;

      try {
        const fileInfo = {
          fileName: img.name || 'unknown',
          fileId: img.id || (img.name + '_' + Date.now()),
          timestamp: Date.now()
        };

        let nextBgUrl = fallbackUrl;
        if (img && img.handle && typeof img.handle.getFile === 'function') {
          const file = await img.handle.getFile();
          if (reqSeq !== this.galleryBgRequestSeq || this.isUnmounted) {
            return;
          }
          createdObjectUrl = URL.createObjectURL(file);
          nextBgUrl = createdObjectUrl;
        }

        if (reqSeq !== this.galleryBgRequestSeq || this.isUnmounted) {
          if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
          return;
        }

        const previousObjectUrl = this.localGalleryBgObjectUrl;
        storage.set(APP_CONFIG.STORAGE_KEYS.LOCAL_GALLERY_BG_FILE_INFO, fileInfo);
        this.localGalleryBgObjectUrl = createdObjectUrl;
        this.localGalleryBgUrl = nextBgUrl;

        if (previousObjectUrl && previousObjectUrl !== createdObjectUrl) {
          URL.revokeObjectURL(previousObjectUrl);
        }
      } catch (e) {
        if (createdObjectUrl) {
          URL.revokeObjectURL(createdObjectUrl);
        }
        console.error('设置本地图库背景失败，保留原背景:', e);
      }
    },
    // 取消使用本地图库背景（同时使进行中的异步背景任务失效）
    cancelLocalGalleryBackground() {
      try {
        this.galleryBgRequestSeq++;
        this.clearInvalidBackgroundSettings();
      } catch (e) {
        console.error('取消本地图库背景失败', e);
      }
    },

    // 按需恢复背景图文件（共用 galleryBgRequestSeq，避免覆盖手动选择，临时失败保留原配置 B-03）
    async restoreLocalGalleryBackground() {
      const reqSeq = ++this.galleryBgRequestSeq;
      let createdObjectUrl = null;
      try {
        const fileInfo = storage.get(APP_CONFIG.STORAGE_KEYS.LOCAL_GALLERY_BG_FILE_INFO);
        if (!fileInfo || !fileInfo.fileName) {
          return;
        }

        const dirHandle = this.galleryDirHandle || await this.getSavedGalleryDirHandle();
        if (!dirHandle || reqSeq !== this.galleryBgRequestSeq || this.isUnmounted) {
          return;
        }

        const perm = await dirHandle.queryPermission?.({ mode: 'read' });
        if ((perm && perm !== 'granted') || reqSeq !== this.galleryBgRequestSeq || this.isUnmounted) {
          return;
        }
        this.galleryDirHandle = dirHandle;

        const fileHandle = await dirHandle.getFileHandle(fileInfo.fileName);
        const file = await fileHandle.getFile();
        if (reqSeq !== this.galleryBgRequestSeq || this.isUnmounted) {
          return;
        }

        createdObjectUrl = URL.createObjectURL(file);
        if (reqSeq !== this.galleryBgRequestSeq || this.isUnmounted) {
          URL.revokeObjectURL(createdObjectUrl);
          return;
        }

        const previousObjectUrl = this.localGalleryBgObjectUrl;
        this.localGalleryBgObjectUrl = createdObjectUrl;
        this.localGalleryBgUrl = createdObjectUrl;
        if (previousObjectUrl && previousObjectUrl !== createdObjectUrl) {
          URL.revokeObjectURL(previousObjectUrl);
        }
      } catch (error) {
        if (createdObjectUrl) {
          URL.revokeObjectURL(createdObjectUrl);
        }
        if (reqSeq !== this.galleryBgRequestSeq || this.isUnmounted) {
          return;
        }
        if (error?.name === 'NotFoundError') {
          console.warn('本地图库背景文件已不存在，清除配置');
          this.clearInvalidBackgroundSettings();
        } else {
          console.warn('暂时无法读取本地图库背景文件，保留原配置:', error);
        }
      }
    },

    // 清除本地图库背景图设置并释放 Blob URL
    clearInvalidBackgroundSettings() {
      this.revokeLocalGalleryBgObjectUrl();
      storage.remove(APP_CONFIG.STORAGE_KEYS.LOCAL_GALLERY_BG_URL);
      storage.remove(APP_CONFIG.STORAGE_KEYS.LOCAL_GALLERY_BG_FILE_INFO);
      this.localGalleryBgUrl = null;
    },
    
    // 关闭工具栏
    closeToolbar() {
      this.toolbarDialogVisible = false;
    },
    
    // 关闭书签管理页面
    closeBookmarkDialog() {
      this.bookmarkDialogVisible = false;
    },
    
    // 关闭Live信息页面
    closeLiveDialog() {
      this.liveDialogVisible = false;
    },
    
    // 回到工具箱
    goBackToToolbar() {
      this.bookmarkDialogVisible = false;
      this.toolbarDialogVisible = true;
    },
    
    // 回到工具箱（从Live页面）
    goBackToToolbarFromLive() {
      this.liveDialogVisible = false;
      this.toolbarDialogVisible = true;
    },
    // 回到工具箱（从企划弹窗）
    goBackToToolbarFromProject() {
      this.projectDialogVisible = false;
      this.toolbarDialogVisible = true;
    },
    
    // 键盘事件处理（模态弹窗 Escape 关闭）
    handleToolbarKeydown(e) {
      if (e.key === 'Escape' && !e.isComposing && !e.defaultPrevented) {
        if (this.$refs.bookmarkManager?.hasOpenAddDialog?.()) {
          this.$refs.bookmarkManager.closeAddBookmarkDialog();
        } else if (this.bookmarkDialogVisible) {
          this.closeBookmarkDialog();
        } else if (this.liveDialogVisible) {
          this.closeLiveDialog();
        } else if (this.localGalleryDialogVisible) {
          this.closeLocalGalleryDialog();
        } else if (this.versionDialogVisible) {
          this.closeVersionModal();
        } else if (this.projectDialogVisible) {
          this.closeProjectDialog();
        } else if (this.toolbarDialogVisible) {
          this.closeToolbar();
        }
      }
    },

    // 处理樱花特效显示变更
    handleSakuraChange(showSakura) {
      this.showSakura = parseBooleanSetting(showSakura, this.capabilities.effects.defaultEffect === 'sakura');
      if (!this.showSakura || this.isUnmounted) {
        this.effectRegistry.stop('sakura');
        return;
      }
      if (!document.getElementById('sakura-script')) {
        const script = document.createElement('script');
        script.id = 'sakura-script';
        script.src = '/js/flower.js';
        document.body.appendChild(script);
      }
      this.effectRegistry.start('sakura');
    },

    // 获取当前企划的默认成员
    getDefaultMember() {
      return getDefaultMemberByProject(this.currentProject);
    },

    // 关闭企划弹窗
    closeProjectDialog() {
      this.projectDialogVisible = false;
    },
    // 零资源包时从切换企划弹窗直达设置页
    openOptionsPage() {
      const url = (typeof chrome !== 'undefined' && chrome?.runtime?.getURL)
        ? chrome.runtime.getURL('options.html')
        : 'options.html';
      window.open(url, '_blank', 'noopener,noreferrer');
      this.closeProjectDialog();
    },
    // 选择企划
    chooseProject(project) {
      const normalized = normalizeProject(project);
      if (normalized === this.currentProject) {
        this.closeProjectDialog();
        return; // 已是当前企划，不处理
      }
      const newDefaultMember = getDefaultMemberByProject(normalized);
      storage.set(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT, normalized);
      storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER, newDefaultMember);
      this.handleProjectSync(normalized, newDefaultMember);
      notifyNewTab('PROJECT_CHANGE', {
        currentProject: normalized,
        memberName: newDefaultMember
      });
      this.closeProjectDialog();
    }
  },
  watch: {
    currentPack: { handler: 'applyPack', flush: 'sync' }
  },
  mounted() {
    if (window.location.hash === '#zen') history.replaceState(null, '', window.location.pathname + window.location.search);
    this.applyPack();
    
    // 监听键盘事件
    window.addEventListener("keydown", this.keyDown);
    window.addEventListener("keydown", this.handleToolbarKeydown);
    // 监听点击事件，清除导航栏聚焦状态
    document.addEventListener("click", this.handleDocumentClick);
    
    // 监听设置与主题变更
    this.setupSettingsChangeListener();
    // 根据设置启动时间更新
    this.startTimeUpdate();
    // 按需恢复本地图库背景（不主动全量扫描目录）
    this.restoreLocalGalleryBackground();
  },
  
  beforeUnmount() {
    this.isUnmounted = true;
    this.twitterRequestSeq++;
    this.galleryBgRequestSeq++;
    this.galleryScanSeq++;
    // 清理事件监听器
    window.removeEventListener("keydown", this.keyDown);
    window.removeEventListener("keydown", this.handleToolbarKeydown);
    document.removeEventListener("click", this.handleDocumentClick);
    if (this.localStorageListener) {
      window.removeEventListener('storage', this.localStorageListener);
      this.localStorageListener = null;
    }
    if (this.chromeMessageListener && typeof chrome !== 'undefined' && chrome?.runtime?.onMessage) {
      chrome.runtime.onMessage.removeListener(this.chromeMessageListener);
      this.chromeMessageListener = null;
    }
    if (this.chromeStorageListener && typeof chrome !== 'undefined' && chrome?.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(this.chromeStorageListener);
      this.chromeStorageListener = null;
    }
    // 取消未完成的网络请求
    this.abortPendingTwitterRequest();
    // 停止时间更新
    this.stopTimeUpdate();
    this.effectRegistry.stopAll();
    // 释放所有本地图库 Blob URL 并关闭 IndexedDB
    this.revokeGalleryThumbnailUrls();
    this.revokeLocalGalleryBgObjectUrl();
    this.closeGalleryDB();
  },
  computed: {
    capabilities() {
      return resolveCapabilities(this.currentPack);
    },
    toolbarItems() {
      return this.baseToolbarItems.filter(item => item.action !== 'pending' && (item.action !== 'live' || this.capabilities.events.enabled));
    },
    showDock() {
      return this.home.quickLinksLayout === 'dock' && this.showBottomBookmarkBar;
    },
    // 暴露 APP_CONFIG 到模板
    APP_CONFIG() {
      return APP_CONFIG;
    },
    
    // 搜索引擎列表
    searchEngines() {
      return searchEngines;
    },
    
    // 当前成员索引
    selectMemberThemeIndex() {
      return this.members.findIndex(m => m.name === this.selectMember);
    },
    
    backgroundOverride() {
      return this.localGalleryBgUrl || this.customBgUrl;
    },
    // 主容器样式
    mainStyle() {
      return {
        ...this.backdropStyle,
        '--custom-bg': this.backgroundOverride ? `url(${JSON.stringify(String(this.backgroundOverride))})` : null,
        '--bg-dim': this.home.bgDimOpacity,
        '--bg-blur': `${this.home.bgBlurPx}px`,
        height: '100vh',
        width: '100vw',
        margin: 0,
        padding: 0,
      };
    },
    
    // 导航栏样式
    menuStyle() {
      // 零资源包时不渲染导航栏，保持页面干净通透。
      if (!this.currentPack) {
        return {
          background: 'transparent',
          borderBottom: 'none',
          boxShadow: 'none'
        };
      }

      // 如果有自定义背景图或本地图库背景，使用增强的玻璃透视效果
      if (this.localGalleryBgUrl || this.customBgUrl) {
        return {
          background: 'rgba(255, 255, 255, 0.08)',
          backdropFilter: 'blur(25px) saturate(1.8)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.15)',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.2)',
          border: '1px solid rgba(255, 255, 255, 0.12)'
        };
      }
      
      // 安全检查：确保成员数据存在
      if (!this.members || this.members.length === 0 || this.selectMemberThemeIndex === -1) {
        return {
          background: 'rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(20px)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.2)',
          boxShadow: '0 2px 20px rgba(0, 0, 0, 0.1)'
        };
      }
      
      // 默认主题背景图时，使用成员主题色
      const member = this.members[this.selectMemberThemeIndex];
      if (!member || !member.color) {
        return {
          background: 'rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(20px)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.2)',
          boxShadow: '0 2px 20px rgba(0, 0, 0, 0.1)'
        };
      }
      
      const hex = member.color;
      const { r, g, b } = this.hexToRgb(hex);
      // 根据颜色亮度调整透明度，深色用更高透明度，浅色用更低透明度
      const brightness = (r * 299 + g * 587 + b * 114) / 1000;
      const alpha = brightness > 128 ? 0.15 : 0.25;
      return {
        background: `linear-gradient(135deg, 
          rgba(${r}, ${g}, ${b}, ${alpha}), 
          rgba(${r}, ${g}, ${b}, ${alpha * 0.6}),
          rgba(0, 0, 0, 0.1)
        )`,
        backdropFilter: 'blur(20px)',
        borderBottom: `1px solid rgba(${r}, ${g}, ${b}, 0.2)`,
        boxShadow: `0 2px 20px rgba(${r}, ${g}, ${b}, 0.1)`
      };
    },
    
    // 弹窗共用角色立绘背景样式
    memberModalBackgroundStyle() {
      if (!this.members || this.members.length === 0 || this.selectMemberThemeIndex === -1) {
        return {};
      }
      return {
        backgroundImage: this.wallpaperStyle,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat'
      };
    },
    toolbarBackgroundStyle() {
      return this.memberModalBackgroundStyle;
    },
    bookmarkBackgroundStyle() {
      return this.memberModalBackgroundStyle;
    },
    liveBackgroundStyle() {
      return this.memberModalBackgroundStyle;
    },
    
  }
};
</script>
<!--*****************************************************************************************************************-->
<style scoped>

/* 导航栏中间成员列表滚动容器（不影响图标尺寸） */
.nav-scroll { flex: 1 1 auto; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
.nav-scroll::-webkit-scrollbar { display: none; }
.nav-members { display: inline-flex; align-items: center; }

/* 零资源包时切换企划弹窗的友好提示 */
.project-empty { padding: 12px 0 20px; }
.project-empty-hint { margin: 8px 0 0; font-size: 13px; color: rgba(255, 255, 255, 0.75); text-align: center; }

/* 恢复为默认导航样式，无额外自定义容器 */

::v-deep(.el-menu--horizontal) {
  border-bottom: none !important;
  box-shadow: none !important;
  padding: 0 20px;
  height: 70px;
  transition: all 0.3s ease;
  /* 容器交给 .nav-scroll 控制滚动，不再显示菜单本身滚动条 */
}

::v-deep(.el-menu-item) {
  height: 70px;
  line-height: 70px;
  padding: 0 15px;
  margin: 0 5px;
  border-radius: 8px;
  transition: all 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  position: relative;
  overflow: visible;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto; /* 防止菜单项换行，配合横向滚动 */
}

::v-deep(.el-menu-item:hover) {
  background: rgba(255, 255, 255, 0.08) !important;
  transform: translateY(-1px);
}

::v-deep(.el-menu-item.is-active) {
  background: rgba(255, 255, 255, 0.12) !important;
  transform: translateY(-1px);
}

/* 自定义背景图时的导航栏悬停效果 */
.mainStyle.has-custom-bg ::v-deep(.el-menu-item:hover) {
  background: rgba(255, 255, 255, 0.12) !important;
  backdrop-filter: blur(10px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.3);
  transform: translateY(-1px);
}

.mainStyle.has-custom-bg ::v-deep(.el-menu-item.is-active) {
  background: rgba(255, 255, 255, 0.15) !important;
  backdrop-filter: blur(10px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.35);
  transform: translateY(-1px);
}

::v-deep(.el-menu-item img) {
  max-height: 45px;
  width: auto;
  transition: all 0.3s ease;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
  transform-origin: center;
  position: relative;
  z-index: 1;
}

::v-deep(.el-menu-item:hover img) {
  transform: scale(1.05);
  filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.3));
  z-index: 2;
}

/* 自定义背景图时的图片悬停效果 - 确保不影响布局 */
.mainStyle.has-custom-bg ::v-deep(.el-menu-item img) {
  transform-origin: center;
  position: relative;
  z-index: 1;
}

.mainStyle.has-custom-bg ::v-deep(.el-menu-item:hover img) {
  transform: scale(1.05);
  z-index: 2;
}

::v-deep(.el-avatar) {
  transition: all 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.2);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  transform-origin: center;
  position: relative;
  z-index: 1;
}

::v-deep(.el-menu-item:hover .el-avatar) {
  transform: scale(1.05);
  border-color: rgba(255, 255, 255, 0.4);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
  z-index: 2;
}

/* 自定义背景图时的头像悬停效果 - 确保不影响布局 */
.mainStyle.has-custom-bg ::v-deep(.el-avatar) {
  transform-origin: center;
  position: relative;
  z-index: 1;
}

.mainStyle.has-custom-bg ::v-deep(.el-menu-item:hover .el-avatar) {
  transform: scale(1.05);
  z-index: 2;
}

::v-deep(.el-button) {
  border-radius: 16px;
  padding: 8px 18px;
  font-weight: 600;
  transition: all 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  border: 2px solid rgba(255, 255, 255, 0.4);
  background: linear-gradient(135deg, 
    rgba(255, 255, 255, 0.15), 
    rgba(255, 255, 255, 0.08)
  );
  color: #fff;
  text-shadow: 
    0 1px 3px rgba(0, 0, 0, 0.5),
    0 0 6px rgba(0, 0, 0, 0.3);
  box-shadow: 
    0 2px 8px rgba(0, 0, 0, 0.15),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

/* 自定义背景图时的按钮样式 */
.mainStyle.has-custom-bg ::v-deep(.el-button) {
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(15px);
  color: #1f2937;
  text-shadow: 0 1px 3px rgba(255, 255, 255, 0.8);
  box-shadow: 
    0 4px 16px rgba(0, 0, 0, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.3);
}

::v-deep(.el-button:hover) {
  background: linear-gradient(135deg, 
    rgba(255, 255, 255, 0.25), 
    rgba(255, 255, 255, 0.15)
  );
  border-color: rgba(255, 255, 255, 0.6);
  transform: translateY(-2px);
  box-shadow: 
    0 4px 12px rgba(0, 0, 0, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.3);
  text-shadow: 
    0 1px 3px rgba(0, 0, 0, 0.6),
    0 0 8px rgba(0, 0, 0, 0.4);
}

/* 自定义背景图时的按钮悬停效果 */
.mainStyle.has-custom-bg ::v-deep(.el-button:hover) {
  background: rgba(255, 255, 255, 0.15);
  backdrop-filter: blur(20px);
  border-color: rgba(255, 255, 255, 0.35);
  box-shadow: 
    0 8px 24px rgba(0, 0, 0, 0.15),
    inset 0 1px 0 rgba(255, 255, 255, 0.4);
  text-shadow: 0 1px 3px rgba(255, 255, 255, 0.9);
}

/* 微妙的悬停效果 */
::v-deep(.el-menu-item:not(:hover)) {
  opacity: 0.9;
}

::v-deep(.el-menu-item:hover) {
  opacity: 1;
}

/* 成员动态按钮特殊效果 - 在浅色背景下更突出 */
::v-deep(.el-menu-item:last-child .el-button) {
  position: relative;
}

/* 添加微妙的发光效果 */
@keyframes buttonGlow {
  0%, 100% {
    box-shadow: 
      0 2px 8px rgba(0, 0, 0, 0.15),
      inset 0 1px 0 rgba(255, 255, 255, 0.2),
      0 0 0 0 rgba(255, 255, 255, 0.1);
  }
  50% {
    box-shadow: 
      0 2px 8px rgba(0, 0, 0, 0.15),
      inset 0 1px 0 rgba(255, 255, 255, 0.2),
      0 0 0 2px rgba(255, 255, 255, 0.1);
  }
}

::v-deep(.el-menu-item:last-child .el-button:not(:hover)) {
  animation: buttonGlow 3s ease-in-out infinite;
}

/* 未读推文红点提醒样式 */
.unread-badge {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 12px;
  height: 12px;
  background: #ff4757;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.1);
  z-index: 1000;
  overflow: visible;
}

/* 确保按钮有相对定位以支持红点 */
::v-deep(.el-menu-item:last-child .el-button) {
  position: relative;
  overflow: visible;
}

/* 确保菜单项不会截取红点 */
::v-deep(.el-menu-item:last-child) {
  overflow: visible;
}

/* 顶部分割线 */
.drawer-divider {
  height: 1px;
  background: linear-gradient(90deg, 
    transparent, 
    rgba(0, 0, 0, 0.1), 
    transparent
  );
  margin: 0;
}

/* 成员动态抽屉样式 */
.member-filter-container {
  padding: 8px 24px 16px;
  background: rgba(255, 255, 255, 0.9);
  border-bottom: 1px solid rgba(0, 0, 0, 0.1);
  backdrop-filter: blur(10px);
}


.member-filter-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 10px;
}

.member-filter-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px 6px;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  background: rgba(255, 255, 255, 0.5);
  border: 2px solid transparent;
}

.member-filter-item:hover {
  background: rgba(255, 255, 255, 0.8);
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.member-filter-item.active {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-color: #667eea;
  color: white;
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(102, 126, 234, 0.3);
}

.member-avatar {
  margin-bottom: 6px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

.member-name {
  font-size: 10px;
  font-weight: 500;
  text-align: center;
  line-height: 1.2;
  margin-top: 4px;
}

/* 空状态样式 */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
  text-align: center;
}

.empty-icon {
  font-size: 48px;
  margin-bottom: 16px;
  opacity: 0.6;
}

.empty-text {
  font-size: 16px;
  color: #666;
  font-weight: 500;
}

/* 推文列表样式 */
.tweet-list {
  padding: 0 8px 20px;
}

.tweet-card {
  background: rgba(255, 255, 255, 0.9);
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.2);
  transition: all 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  backdrop-filter: blur(10px);
}

.tweet-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.tweet-card.first-tweet {
  margin-top: 20px;
}

.tweet-header {
  display: flex;
  align-items: center;
  margin-bottom: 10px;
}

.tweet-avatar {
  margin-right: 12px;
  cursor: pointer;
  border: 2px solid rgba(255, 255, 255, 0.3);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
  transition: all 0.3s ease;
}

.tweet-avatar:hover {
  transform: scale(1.05);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.tweet-user-info {
  flex: 1;
}

.tweet-username {
  font-weight: 600;
  font-size: 16px;
  color: #333;
  margin-bottom: 2px;
}

.tweet-source {
  font-size: 12px;
  color: #666;
  margin-left: 8px;
  font-weight: 400;
}

.tweet-time {
  font-size: 12px;
  color: #999;
}

.tweet-content {
  font-size: 15px;
  line-height: 1.6;
  color: #333;
  margin-bottom: 10px;
  white-space: pre-line;
}

.tweet-source-info {
  background: rgba(102, 126, 234, 0.1);
  border: 1px solid rgba(102, 126, 234, 0.2);
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  color: #666;
  margin-bottom: 10px;
}

.tweet-source-info i {
  margin-right: 4px;
  color: #667eea;
}

.tweet-source-info strong {
  color: #667eea;
  cursor: pointer;
  font-weight: 600;
}

.tweet-media {
  margin-bottom: 10px;
}

.tweet-image-container {
  margin-bottom: 8px;
}

.tweet-image {
  width: 100%;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.tweet-image:hover {
  transform: scale(1.02);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
}

.tweet-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 10px;
  border-top: 1px solid rgba(0, 0, 0, 0.05);
}

.tweet-link {
  display: flex;
  align-items: center;
  font-size: 14px;
  color: #667eea;
  text-decoration: none;
  font-weight: 500;
  transition: all 0.3s ease;
}

.tweet-link:hover {
  color: #5a6fd8;
  transform: translateX(2px);
}


.tweet-original {
  font-size: 12px;
  color: #999;
}

/* 筛选状态样式 */
.filter-status {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  background: rgba(255, 255, 255, 0.9);
  border-top: 1px solid rgba(0, 0, 0, 0.1);
  backdrop-filter: blur(10px);
}

.filter-info {
  display: flex;
  align-items: center;
  font-size: 13px;
  color: #666;
}


.clear-filter-btn {
  border-radius: 20px;
  padding: 6px 16px;
  font-size: 12px;
}


.mainStyle {
  isolation: isolate;
  display: flex;
  flex-direction: column;
  font-family: 'Avenir Next', 'PingFang SC', 'Microsoft YaHei UI', sans-serif;
  --edge: clamp(14px, 2vw, 28px);
  --footer-space: 86px;
}
.background-dim {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: rgb(0 0 0 / var(--bg-dim));
  backdrop-filter: blur(var(--bg-blur));
}
.mainStyle :deep(.el-menu--horizontal) { flex: none; }
.dashboard {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;
  display: flex;
  flex-direction: column;
  color: white;
  text-align: center;
  padding: clamp(20px, 5vh, 64px) 0 var(--footer-space);
  text-shadow: 0 2px 14px #06161e80, 0 1px 3px #0006;
}
.home-stack {
  margin: auto 0;
  display: flex;
  flex-direction: column;
  gap: clamp(18px, 3.8vh, 38px);
  align-items: center;
  padding-bottom: clamp(24px, 5vh, 60px);
}
.clock-block { max-width: 90vw; overflow-wrap: anywhere; }
.calendar { font-size: 14px; letter-spacing: .18em; font-weight: 500; }
.clock {
  display: block;
  font: 300 clamp(60px, min(19vw, 15vh), 136px)/1.15 'Segoe UI Variable Display', 'Avenir Next', 'Segoe UI', sans-serif;
  letter-spacing: -.055em;
  font-variant-numeric: tabular-nums;
  margin: .035em 0 .1em;
  white-space: nowrap;
}
.clock.detailed { font-size: clamp(42px, min(16vw, 13vh), 114px); }
.clock small { font-size: .22em; letter-spacing: .03em; margin-left: .5em; }
.greeting { font-size: clamp(20px, 3vh, 30px); letter-spacing: .04em; font-weight: 500; }
.daily-quote { margin: 0 auto; max-width: min(86vw, 56ch); font-size: 14px; line-height: 1.7; letter-spacing: .07em; overflow-wrap: anywhere; text-wrap: balance; }
.dashboard :deep(.search-bar-wrapper) { z-index: 110; }
.dashboard :deep(.search-bar) { background: rgb(23 36 45 / 42%); }
.dashboard :deep(.search-bar.is-focused) { background: rgb(14 27 36 / 68%); }
.dashboard :deep(.search-input::placeholder) { color: #fffd; }
.dashboard :deep(.guide-card) { padding: 16px 24px; background: #10212b45; }
.dashboard :deep(.guide-hint) { color: #fffd; }
.corner-tools {
  position: fixed; left: var(--edge); bottom: var(--edge); display: flex; gap: 8px; z-index: 80;
}
.corner-tools button {
  display: grid; place-items: center; width: 44px; height: 44px; cursor: pointer;
  background: #ffffff21; color: white; border: 1px solid #ffffff47; border-radius: 50%; backdrop-filter: blur(16px);
}
.corner-tools button:hover { background: #ffffff40; }
.corner-tools svg { width: 21px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.mainStyle :deep(.todo-widget) { bottom: var(--edge); right: var(--edge); z-index: 120; }
.mainStyle :deep(.todo-panel) { max-height: calc(100vh - 96px); overflow: auto; }
.mainStyle :deep(.bottom-bookmark-bar) { max-width: 90vw; bottom: 14px; }
.mainStyle :deep(:focus-visible:not(input)) { outline: 2px solid white; outline-offset: 2px; }
@media (max-width: 760px) {
  .has-dock { --footer-space: 146px; }
  .mainStyle :deep(.bottom-bookmark-bar) { bottom: 68px; }
}
@media (prefers-reduced-motion: reduce) {
  .mainStyle :deep(*) { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
}

/* 搜索容器样式 */
.search-container {
  position: absolute;
  top: 150px;
  left: 0;
  right: 0;
  display: flex;
  justify-content: center;
  padding: 0 20px;
}

/* 搜索框大小样式 */
.search-container.search-large .search-wrapper {
  height: 55px;
  max-width: 500px;
}

.search-container.search-medium .search-wrapper {
  height: 45px;
  max-width: 400px;
}

.search-container.search-small .search-wrapper {
  height: 35px;
  max-width: 300px;
}

/* 搜索框大小对应的图标和字体 */
.search-container.search-large .search-icon img {
  height: 20px;
  width: 20px;
}

.search-container.search-medium .search-icon img {
  height: 16px;
  width: 16px;
}

.search-container.search-small .search-icon img {
  height: 14px;
  width: 14px;
}

.search-container.search-large .search-input {
  font-size: 16px;
}

.search-container.search-medium .search-input {
  font-size: 14px;
}

.search-container.search-small .search-input {
  font-size: 12px;
}

.search-wrapper {
  position: relative;
  width: 100%;
  max-width: 500px;
  height: 55px;
  background: linear-gradient(135deg, 
    rgba(255, 255, 255, 0.25), 
    rgba(255, 255, 255, 0.1),
    rgba(0, 0, 0, 0.1)
  );
  border-radius: 30px;
  backdrop-filter: blur(15px);
  border: 2px solid rgba(255, 255, 255, 0.3);
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  display: flex;
  align-items: center;
  padding: 0 25px;
  box-shadow: 
    0 4px 20px rgba(0, 0, 0, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.3),
    0 0 0 1px rgba(0, 0, 0, 0.1);
}

.search-wrapper:hover {
  background: linear-gradient(135deg, 
    rgba(255, 255, 255, 0.35), 
    rgba(255, 255, 255, 0.2),
    rgba(0, 0, 0, 0.05)
  );
  border-color: rgba(255, 255, 255, 0.5);
  box-shadow: 
    0 8px 30px rgba(0, 0, 0, 0.25),
    inset 0 1px 0 rgba(255, 255, 255, 0.4),
    0 0 0 1px rgba(0, 0, 0, 0.15);
  transform: translateY(-2px) scale(1.02);
}

.search-wrapper.focused {
  background: linear-gradient(135deg, 
    rgba(255, 255, 255, 0.4), 
    rgba(255, 255, 255, 0.25),
    rgba(0, 0, 0, 0.1)
  ) !important;
  border-color: rgba(255, 255, 255, 0.7) !important;
  box-shadow: 
    0 12px 40px rgba(0, 0, 0, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.5),
    0 0 0 4px rgba(255, 255, 255, 0.15),
    0 0 0 1px rgba(0, 0, 0, 0.2) !important;
  transform: translateY(-4px) scale(1.05) !important;
}

.search-icon {
  margin-right: 15px;
  opacity: 0.7;
  transition: all 0.3s ease;
  filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.3));
}

.search-wrapper:hover .search-icon {
  opacity: 0.8;
  transform: scale(1.05);
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.4));
}

.search-wrapper.focused .search-icon {
  opacity: 0.9;
  transform: scale(1.1);
  filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.5));
}

.search-input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  color: #ffffff;
  font-size: 16px;
  font-weight: 500;
  height: 100%;
  text-shadow: 
    0 1px 3px rgba(0, 0, 0, 0.7),
    0 0 6px rgba(0, 0, 0, 0.3);
}

.search-input::placeholder {
  color: rgba(255, 255, 255, 0.8);
  font-weight: 400;
  text-shadow: 
    0 1px 3px rgba(0, 0, 0, 0.6),
    0 0 4px rgba(0, 0, 0, 0.2);
  transition: all 0.3s ease;
}

.search-wrapper.focused .search-input::placeholder {
  color: rgba(255, 255, 255, 0.9);
  text-shadow: 
    0 1px 3px rgba(0, 0, 0, 0.7),
    0 0 5px rgba(0, 0, 0, 0.3);
}

.search-underline {
  position: absolute;
  bottom: 8px;
  left: 50%;
  width: 0;
  height: 3px;
  background: linear-gradient(90deg, 
    rgba(102, 126, 234, 0.8), 
    rgba(118, 75, 162, 0.8),
    rgba(255, 107, 107, 0.8)
  );
  border-radius: 2px;
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  transform: translateX(-50%);
  box-shadow: 0 0 10px rgba(102, 126, 234, 0.3);
}

.search-wrapper.focused .search-underline {
  width: 85%;
  box-shadow: 0 0 15px rgba(102, 126, 234, 0.5);
}

/* 小尺寸搜索框的横条特效调整 */
.search-container.search-small .search-underline {
  bottom: 6px;
  height: 2px;
}

.search-container.search-small .search-wrapper.focused .search-underline {
  width: 75%;
}

/* 中等尺寸搜索框的横条特效调整 */
.search-container.search-medium .search-underline {
  bottom: 7px;
  height: 2.5px;
}

.search-container.search-medium .search-wrapper.focused .search-underline {
  width: 80%;
}

/* 添加微妙的呼吸动画 */
@keyframes gentlePulse {
  0%, 100% {
    box-shadow: 
      0 4px 20px rgba(0, 0, 0, 0.1),
      inset 0 1px 0 rgba(255, 255, 255, 0.2);
  }
  50% {
    box-shadow: 
      0 6px 25px rgba(0, 0, 0, 0.12),
      inset 0 1px 0 rgba(255, 255, 255, 0.25);
  }
}

.search-wrapper:not(.focused):not(:hover) {
  animation: gentlePulse 4s ease-in-out infinite;
}

::v-deep(.el-avatar) {    /*全局avatar样式*/
  background-color: transparent !important;
}

::v-deep(.el-image) {    /*禁用el-image拖拽*/
  -webkit-user-drag: none;
  -khtml-user-drag: none;
  -moz-user-drag: none;
  -o-user-drag: none;
  user-drag: none;
}

::v-deep(.el-image img) {    /*禁用el-image内部img拖拽*/
  -webkit-user-drag: none;
  -khtml-user-drag: none;
  -moz-user-drag: none;
  -o-user-drag: none;
  user-drag: none;
}

/* 全局禁用所有图片拖拽 */
img {
  -webkit-user-drag: none;
  -khtml-user-drag: none;
  -moz-user-drag: none;
  -o-user-drag: none;
  user-drag: none;
}
</style>

<style>
html, body, #app {  /*清除自带外边框*/
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  overflow: hidden;
}

/* 自定义背景图覆盖层 - 完全独立于默认背景图 */
.mainStyle.has-custom-bg::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-image: var(--custom-bg);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  z-index: -2;
  pointer-events: none;
}

/* 自定义背景与遮罩在主容器内独立分层 */
.mainStyle {
  position: relative;
}

.mainStyle.has-custom-bg {
  background-image: none !important;
}

/* 工具箱按钮样式 */
.toolbar-button {
  position: fixed;
  bottom: 20px;
  right: 20px;
  width: 50px;
  height: 50px;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 50%;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
  z-index: 1000;
  backdrop-filter: blur(10px);
  border: 2px solid rgba(255, 255, 255, 0.3);
}

.toolbar-button:hover {
  transform: translateY(-2px) scale(1.05);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
  background: rgba(255, 255, 255, 1);
}

.toolbar-icon {
  width: 24px;
  height: 24px;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
}

/* 企划选择弹窗样式（与其它模态一致的毛玻璃风格，尺寸更大） */
.project-modal { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.5); backdrop-filter: blur(12px) saturate(1.5); -webkit-backdrop-filter: blur(12px) saturate(1.5); display: flex; align-items: center; justify-content: center; z-index: 9999; }
.project-modal-content { width: 75vw; height: 70vh; border-radius: 16px; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.4); overflow: hidden; display: flex; flex-direction: column; position: relative; }
.project-modal-content::before { content: ''; position: absolute; inset: 0; background: rgba(0, 0, 0, 0.35); z-index: 1; border-radius: 16px; pointer-events: none; }
.project-header { background: transparent; border: none; box-shadow: none; padding: 0; height: 0; display: block; position: relative; z-index: 2; }
.project-back-btn { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.2); color: #fff; cursor: pointer; transition: all 0.3s ease; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%; z-index: 3; }
.project-back-btn:hover { background: rgba(255, 255, 255, 0.2); transform: translateY(-50%) scale(1.08); }
.project-back-btn .back-icon { width: 20px; height: 20px; filter: brightness(0) invert(1); }
.project-grid { flex: 1; overflow: auto; position: relative; z-index: 2; display: grid; grid-template-columns: 1fr 1fr; gap: 24px; padding: 24px; background: rgba(255, 255, 255, 0.08); backdrop-filter: blur(15px) saturate(1.5); -webkit-backdrop-filter: blur(15px) saturate(1.5); place-content: center; align-content: safe center; justify-items: center; align-items: center; }
.project-item { background: rgba(255, 255, 255, 0.18); border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 12px; padding: 30px 20px; display: flex; flex-direction: column; align-items: center; cursor: pointer; transition: all 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94); position: relative; overflow: hidden; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.4); }
.project-item:hover { transform: translateY(-3px) scale(1.02); background: rgba(255, 255, 255, 0.25); backdrop-filter: blur(22px) saturate(1.8); -webkit-backdrop-filter: blur(22px) saturate(1.8); border-color: rgba(255, 255, 255, 0.5); box-shadow: 0 8px 25px rgba(0, 0, 0, 0.25), 0 0 20px rgba(255, 255, 255, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.5); }
.project-item.active { box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.35) inset; }
.project-logo { width: 260px; height: auto; object-fit: contain; filter: drop-shadow(0 4px 12px rgba(0,0,0,0.25)); }
.project-name { margin-top: 12px; color: #fff; font-weight: 600; text-shadow: 0 1px 3px rgba(0,0,0,0.45); font-size: 16px; }

/* 本地图库样式 */
.gallery-header { font-weight: 600; font-size: 18px; }
.gallery-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; max-height: 100%; overflow: auto; padding-right: 8px; }
.gallery-item { width: 100%; aspect-ratio: 1 / 1; overflow: hidden; border-radius: 12px; background: rgba(255,255,255,0.12); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; position: relative; cursor: pointer; transition: transform .2s ease, box-shadow .2s ease; }
.gallery-image { width: 100%; height: 100%; object-fit: contain; object-position: center; display: block; background: rgba(255,255,255,0.05); transition: transform .25s ease, filter .25s ease; }
.gallery-item::after { content: '点击设为背景'; position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%); background: rgba(0,0,0,0.45); color: #fff; font-size: 12px; padding: 4px 8px; border-radius: 10px; opacity: 0; transition: opacity .2s ease; pointer-events: none; }
.gallery-current-tile::after { content: '取消设为背景'; }
.gallery-item:hover { transform: translateY(-3px); box-shadow: 0 8px 20px rgba(0,0,0,0.2); }
.gallery-item:hover .gallery-image { transform: scale(1.03); filter: saturate(1.1); }
.gallery-item:hover::after { opacity: 1; }

/* 当前背景图角标 */
.gallery-current-tile { position: relative; }
.gallery-badge { position: absolute; top: 8px; left: 8px; background: rgba(0,0,0,0.55); color: #fff; font-size: 12px; padding: 4px 8px; border-radius: 8px; }
.gallery-empty { padding: 32px; color: #fff; font-weight: 800; text-align: center; font-size: 18px; letter-spacing: 0.5px; }

/* 本地图库弹窗毛玻璃风格（与其他模态保持一致） */
.gallery-modal { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.5); backdrop-filter: blur(12px) saturate(1.5); -webkit-backdrop-filter: blur(12px) saturate(1.5); display: flex; align-items: center; justify-content: center; z-index: 9999; }
.gallery-modal-content { width: 85vw; height: 85vh; border-radius: 16px; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.4); overflow: hidden; display: flex; flex-direction: column; position: relative; }
.gallery-modal-content::before { content: ''; position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.3); z-index: 1; border-radius: 16px; pointer-events: none; }
.gallery-header { background: rgba(255, 255, 255, 0.15); backdrop-filter: blur(20px) saturate(1.8); -webkit-backdrop-filter: blur(20px) saturate(1.8); border-bottom: 1px solid rgba(255, 255, 255, 0.2); box-shadow: 0 8px 32px rgba(0, 0, 0, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.3); border: 1px solid rgba(255, 255, 255, 0.2); padding: 20px 24px; display: flex; align-items: center; justify-content: space-between; border-radius: 16px 16px 0 0; position: relative; z-index: 2; }
.gallery-title-header { color: #fff; font-weight: 600; font-size: 18px; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5); margin: 0; flex: 1; text-align: center; }
.gallery-back-btn { background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.2); color: #fff; cursor: pointer; transition: all 0.3s ease; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%; margin-right: 12px; z-index: 10; position: relative; }
.gallery-back-btn .back-icon { width: 20px; height: 20px; filter: brightness(0) invert(1); display: block; }
.gallery-back-btn:hover { background: rgba(255, 255, 255, 0.2); transform: scale(1.1); }
.gallery-close-btn { background: none; border: none; color: #fff; font-size: 24px; cursor: pointer; transition: all 0.3s ease; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: 50%; }
.gallery-close-btn:hover { background: rgba(255, 255, 255, 0.1); transform: scale(1.1); }
.gallery-body { flex: 1; padding: 20px; background: rgba(255, 255, 255, 0.08); backdrop-filter: blur(15px) saturate(1.5); -webkit-backdrop-filter: blur(15px) saturate(1.5); overflow: hidden; position: relative; z-index: 2; }
.gallery-body .gallery-grid { max-height: 100%; overflow: auto; }
.gallery-actions { display: flex; gap: 8px; margin-bottom: 12px; }

/* 版本更新信息排版 */
.version-body { flex: 1; padding: 24px; overflow: auto; color: #fff; background: rgba(255, 255, 255, 0.08); backdrop-filter: blur(15px) saturate(1.5); -webkit-backdrop-filter: blur(15px) saturate(1.5); position: relative; z-index: 2; }
.version-card { max-width: 920px; margin: 0 auto; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.2); border-radius: 14px; padding: 20px 24px; box-shadow: 0 10px 30px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.25); position: relative; z-index: 2; }
.version-pre { white-space: pre-wrap; line-height: 1.8; font-size: 14px; letter-spacing: 0.2px; color: #f5f7ff; text-shadow: 0 1px 2px rgba(0,0,0,0.35); margin: 0; user-select: text; cursor: text; }
.version-pre::selection { background: rgba(255,255,255,0.2); }

/* 专注模式 (Zen Mode) */
.daily-quote.clickable { cursor: pointer; transition: opacity 0.2s ease; }
.daily-quote.clickable:hover { opacity: 0.98; }
.zen-mode .el-menu,
.zen-mode .dashboard,
.zen-mode .corner-tools,
.zen-mode .bottom-bookmark-bar {
  opacity: 0 !important;
  pointer-events: none !important;
  transform: translateY(6px);
  transition: opacity 0.3s ease, transform 0.3s ease;
}
.zen-mode .background-dim {
  opacity: 0;
  transition: opacity 0.35s ease;
}
.zen-exit-pill {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 40;
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(15, 23, 42, 0.36);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  color: rgba(255, 255, 255, 0.92);
  font-size: 13px;
  cursor: pointer;
  opacity: 0.22;
  transition: opacity 0.25s ease, transform 0.2s ease, background 0.2s ease;
}
.zen-exit-pill:hover {
  opacity: 1;
  background: rgba(15, 23, 42, 0.62);
  transform: translateY(-1px);
}

</style>
