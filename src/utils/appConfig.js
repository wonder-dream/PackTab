/*************************************应用配置常量******************************************/
export const APP_CONFIG = {
  // 应用信息
  VERSION: '1.1.0',
  CONTACT_EMAIL: 'yukijudai.sky@qq.com',
  // API配置
  API_BASE_URL: 'http://103.109.23.45:8115',
  API_TIMEOUT: 15000,
  TWITTER_API_ENDPOINT: '/TwitterController/getTwitterContent',
  ASOBI_TICKET_BOOTS: '/AsobiTicketController/getLiveInfoList',
  VERSION_UPDATE_ENDPOINT: '/VersionUpdateController/getVersionUpdateInfo',
  // 存储键名
  STORAGE_KEYS: {
    DEFAULT_MEMBER: 'defaultMember',
    DEFAULT_SEARCH_ENGINE: 'defaultSearchEngine',
    CUSTOM_BG_URL: 'customBgUrl',
    LOCAL_GALLERY_BG_URL: 'localGalleryBgUrl',
    LOCAL_GALLERY_BG_FILE_INFO: 'localGalleryBgFileInfo',
    SHOW_TIME_DISPLAY: 'showTimeDisplay',
    SHOW_SEARCH_BOX: 'showSearchBox',
    SEARCH_BOX_SIZE: 'searchBoxSize',
    SHOW_BOTTOM_BOOKMARK_BAR: 'showBottomBookmarkBar',
    SHOW_TOOLBAR_BUTTON: 'showToolbarButton',
    SHOW_SAKURA: 'showSakura',
    CURRENT_PROJECT: 'currentProject',
    USER_BOOKMARKS: 'userBookmarks',
    BG_DIM_OPACITY: 'bgDimOpacity',
    BG_BLUR_PX: 'bgBlurPx',
    CLOCK_24H: 'clock24h',
    CLOCK_SHOW_SECONDS: 'clockShowSeconds',
    SHOW_GREETING: 'showGreeting',
    USER_NAME: 'userName',
    QUICK_LINKS_LAYOUT: 'quickLinksLayout',
    SHOW_TODO_WIDGET: 'showTodoWidget',
    SHOW_DAILY_QUOTE: 'showDailyQuote',
    CUSTOM_QUOTE: 'customQuote',
    USER_TODOS: 'userTodos',
    SEARCH_HISTORY: 'searchHistory'
  },
  // 允许“重置设置”清除的白名单键（保护书签、已读推文、本地图库与当前企划）
  RESETTABLE_SETTING_KEYS: [
    'defaultMember',
    'defaultSearchEngine',
    'customBgUrl',
    'showTimeDisplay',
    'showSearchBox',
    'searchBoxSize',
    'showBottomBookmarkBar',
    'showToolbarButton',
    'showSakura',
    'bgDimOpacity',
    'bgBlurPx',
    'clock24h',
    'clockShowSeconds',
    'showGreeting',
    'userName',
    'quickLinksLayout',
    'showTodoWidget',
    'showDailyQuote',
    'customQuote'
  ],
  // 文件上传限制
  UPLOAD: {
    MAX_FILE_SIZE: 4 * 1024 * 1024, // 4MB
    COMPRESS_THRESHOLD: 3 * 1024 * 1024, // 3MB
    COMPRESS_QUALITY: 0.8,
    MAX_IMAGE_WIDTH: 1920
  },
  // 时间更新间隔(用于时间计时)
  TIME_UPDATE_INTERVAL: 1000,
  // 默认值
  DEFAULTS: {
    UTILS_IMAGE_URL:'/utils/',
    SEARCH_ENGINE: 'google',
    SHOW_TIME_DISPLAY: true,
    SHOW_SEARCH_BOX: true,
    SEARCH_BOX_SIZE: 'small',
    SHOW_BOTTOM_BOOKMARK_BAR: true,
    SHOW_TOOLBAR_BUTTON: true,
    SHOW_SAKURA: true,
    CURRENT_PROJECT: '',
    BG_DIM_OPACITY: 0.25,
    BG_BLUR_PX: 0,
    CLOCK_24H: true,
    CLOCK_SHOW_SECONDS: false,
    SHOW_GREETING: true,
    USER_NAME: '',
    QUICK_LINKS_LAYOUT: 'grid',
    SHOW_TODO_WIDGET: true,
    SHOW_DAILY_QUOTE: true,
    CUSTOM_QUOTE: ''
  }
};
/*************************************搜索引擎配置******************************************/
export const searchEngines = [
  { name: 'google', displayName: 'Google', urlTemplate: 'https://www.google.com/search?q=%keyword%' },
  { name: 'baidu', displayName: '百度', urlTemplate: 'https://www.baidu.com/s?wd=%keyword%' },
  { name: 'bilibili', displayName: '哔哩哔哩', urlTemplate: 'https://search.bilibili.com/all?keyword=%keyword%' },
  { name: 'biying', displayName: '必应', urlTemplate: 'https://www.bing.com/search?q=%keyword%' },
  { name: 'github', displayName: 'GitHub', urlTemplate: 'https://github.com/search?q=%keyword%' },
  { name: 'duckduckgo', displayName: 'DuckDuckGo', urlTemplate: 'https://duckduckgo.com/?q=%keyword%' }
];
/*************************************搜索框大小配置******************************************/
export const searchBoxSizes = [
  { name: 'small', displayName: '小', description: '小型搜索框' },
  { name: 'medium', displayName: '中', description: '中型搜索框' },
  { name: 'large', displayName: '大', description: '大型搜索框' }
];
/*************************************每日一言******************************************/
export const DAILY_QUOTES = [
  '慢慢来，比较快。',
  '把今天过好，就是最好的计划。',
  '专注当下，答案会在路上出现。',
  '小小的进步，也是进步。',
  '先完成，再完美。',
  '你不需要很厉害才能开始，但需要开始才会很厉害。',
  '休息不是偷懒，是为了走更远。',
  '与其焦虑未来，不如做好眼前的一件小事。',
  '保持热爱，奔赴山海。',
  '今日事，今日毕；明日愁，明日忧。'
];
/*************************************快捷方式布局配置******************************************/
export const QUICK_LINKS_LAYOUTS = [
  { name: 'grid', displayName: '居中九宫格', description: '在搜索框下方居中展示快捷方式网格' },
  { name: 'dock', displayName: '底部 Dock 栏', description: '固定在屏幕底部悬浮展示' },
  { name: 'hidden', displayName: '隐藏', description: '极简模式，不显示快捷方式' }
];