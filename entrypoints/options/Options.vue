<template>
  <div class="options-container" :style="containerStyle">
    <!-- 头部区域 -->
    <div class="header" :style="headerStyle">
      <div class="logo-section">
        <img 
          :src="`/${IMAGE_URL}${LOGO}`" 
          alt="学マス" 
          class="logo"
          draggable="false"
        />
        <h1 class="title">插件设置</h1>
      </div>
      <el-divider />
    </div>

    <!-- 主要内容区域 -->
    <div class="content">
      <!-- 主题设置区域 -->
      <el-card class="settings-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <span>主题设置</span>
          </div>
        </template>
        
        <!-- 当前主题预览 -->
        <div class="current-theme-section">
          <div class="theme-preview" :style="themePreviewStyle">
            <div class="theme-overlay">
              <div class="content-wrapper">
                <img 
                  :src="`/${IMAGE_URL}${HEAD_IMAGE_PREFIX}${selectedMember}.png`" 
                  class="theme-avatar"
                  draggable="false"
                />
                <h4 class="theme-name">{{ getMemberDisplayName(selectedMember) }}</h4>
              </div>
            </div>
          </div>
        </div>

        <!-- 成员主题选择器 -->
        <div class="member-selector">
          <div class="member-grid">
            <div
              v-for="member in members"
              :key="member.name"
              class="member-item"
              :class="{ active: selectedMember === member.name }"
              :style="getMemberItemStyle(member)"
              @click="changeMemberTheme(member.name)"
              :title="`切换到 ${member.memberName} 主题`"
            >
              <div class="member-content">
                <img 
                  :src="`/${IMAGE_URL}${HEAD_IMAGE_PREFIX}${member.name}.png`" 
                  class="member-avatar"
                  draggable="false"
                />
                <span class="member-name">{{ member.memberName }}</span>
              </div>
            </div>
          </div>
        </div>
      </el-card>

      <!-- 页面组件设置区域 -->
      <el-card class="settings-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <span>页面组件设置</span>
          </div>
        </template>
        
        <div class="setting-item">
          <label class="setting-label">显示时间</label>
          <el-switch v-model="showTimeDisplay" @change="handleTimeDisplayChange" />
        </div>

        <div class="setting-item">
          <label class="setting-label">显示搜索框</label>
          <el-switch v-model="showSearchBox" @change="handleSearchBoxChange" />
        </div>

        <div class="setting-item">
          <label class="setting-label">显示底部书签栏</label>
          <el-switch v-model="showBottomBookmarkBar" @change="handleBottomBookmarkBarChange" />
        </div>

        <div class="setting-item">
          <label class="setting-label">显示工具箱</label>
          <el-switch v-model="showToolbarButton" @change="handleToolbarButtonChange" />
        </div>

        <div class="setting-item">
          <label class="setting-label">樱花飘落</label>
          <el-switch v-model="showSakura" @change="handleSakuraChange" />
        </div>

        <div class="setting-item">
          <label class="setting-label">搜索框大小</label>
          <el-select v-model="searchBoxSize" placeholder="选择搜索框大小" style="width: 200px" @change="handleSearchBoxSizeChange">
            <el-option
              v-for="size in searchBoxSizes"
              :key="size.name"
              :label="size.displayName"
              :value="size.name"
            >
              <span style="float: left">{{ size.displayName }}</span>
              <span style="float: right; color: #8492a6; font-size: 13px">{{ size.description }}</span>
            </el-option>
          </el-select>
        </div>
      </el-card>

      <!-- 功能设置区域 -->
      <el-card class="settings-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <span>功能设置</span>
          </div>
        </template>
        
        <div class="setting-item">
          <label class="setting-label">默认搜索引擎</label>
          <el-select v-model="defaultSearchEngine" placeholder="选择默认搜索引擎" style="width: 200px">
            <el-option
              v-for="engine in searchEngines"
              :key="engine.name"
              :label="engine.displayName"
              :value="engine.name"
            />
          </el-select>
        </div>

        <!-- 自定义背景图设置 -->
        <div class="setting-item">
          <label class="setting-label">自定义背景图</label>
          <div class="custom-bg-container">
            <!-- 上传区域或预览区域 -->
            <el-upload
              v-if="!customBgUrl"
              class="bg-uploader"
              :show-file-list="false"
              :before-upload="beforeBgUpload"
              :http-request="handleBgUpload"
              accept="image/*"
              drag
            >
              <div class="upload-content">
                <el-icon class="bg-uploader-icon"><Plus /></el-icon>
                <div class="upload-text">选择图片</div>
                <div class="upload-hint">支持 JPG、PNG 等格式，最大 4MB</div>
              </div>
            </el-upload>
            
            <!-- 当前背景图预览 -->
            <div v-else class="bg-preview-container">
              <div class="bg-preview">
                <img :src="customBgUrl" alt="自定义背景图" class="bg-preview-image" />
              </div>
              <div class="bg-actions">
                <el-button size="small" @click="removeCustomBg">删除</el-button>
                <el-button size="small" @click="changeCustomBg">更换</el-button>
              </div>
            </div>
          </div>
        </div>

      </el-card>

      <!-- 关于信息区域 -->
      <el-card class="settings-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <span>关于</span>
          </div>
        </template>
        
        <div class="about-content">
          <p><strong>插件名称：</strong>{{ APP_NAME }}</p>
          <p><strong>版本：</strong>{{ APP_CONFIG.VERSION }}</p>
            <p>如有问题反馈或功能建议，欢迎发送邮件至：<a :href="`mailto:${APP_CONFIG.CONTACT_EMAIL}`" style="color: #409EFF; text-decoration: none;">{{ APP_CONFIG.CONTACT_EMAIL }}</a></p>
        </div>
      </el-card>
    </div>

    <!-- 底部操作区域 -->
    <div class="footer">
      <el-divider />
      <div class="footer-actions">
        <el-button @click="resetSettings">重置设置</el-button>
        <el-button type="primary" @click="saveSettings">保存设置</el-button>
      </div>
    </div>
  </div>
</template>

<script>
import { APP_CONFIG, searchEngines, searchBoxSizes } from '/src/utils/appConfig.js'
import { members as gakumasuMembers, DEFAULT_MEMBERS as gakumasuDefaultMembers, APP_NAME as gakumasuAppName, IMAGE_URL as gakumasuImageUrl, HEAD_IMAGE_PREFIX as gakumasuHeadImagePrefix, LOGO as gakumasuLogo } from '/src/utils/gakumasuConfig.js'
import { members as shinymasuMembers, DEFAULT_MEMBERS as shinymasuDefaultMembers, APP_NAME as shinymasuAppName, IMAGE_URL as shinymasuImageUrl, HEAD_IMAGE_PREFIX as shinymasuHeadImagePrefix, LOGO as shinymasuLogo } from '/src/utils/shinymasuConfig.js'
import {
  storage,
  notifyNewTab,
  parseBooleanSetting,
  hexToRgb,
  toRgba,
  normalizeProject,
  getDefaultMemberByProject
} from '/src/utils/util.js'
import { Plus} from '@element-plus/icons-vue'

export default {
  name: "Options",
  components: {
    Plus,
  },
  data() {
    const currentProject = normalizeProject(
      storage.get(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT) || APP_CONFIG.DEFAULTS.CURRENT_PROJECT
    );
    return {
      // 当前企划
      currentProject,
      selectedMember: storage.get(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER) || getDefaultMemberByProject(currentProject),
      defaultSearchEngine: storage.get(APP_CONFIG.STORAGE_KEYS.DEFAULT_SEARCH_ENGINE) || APP_CONFIG.DEFAULTS.SEARCH_ENGINE,
      customBgUrl: storage.get(APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL) || null,
      showTimeDisplay: parseBooleanSetting(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_TIME_DISPLAY), APP_CONFIG.DEFAULTS.SHOW_TIME_DISPLAY),
      showSearchBox: parseBooleanSetting(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_SEARCH_BOX), APP_CONFIG.DEFAULTS.SHOW_SEARCH_BOX),
      searchBoxSize: storage.get(APP_CONFIG.STORAGE_KEYS.SEARCH_BOX_SIZE) || APP_CONFIG.DEFAULTS.SEARCH_BOX_SIZE,
      showBottomBookmarkBar: parseBooleanSetting(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_BOTTOM_BOOKMARK_BAR), APP_CONFIG.DEFAULTS.SHOW_BOTTOM_BOOKMARK_BAR),
      showToolbarButton: parseBooleanSetting(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_TOOLBAR_BUTTON), APP_CONFIG.DEFAULTS.SHOW_TOOLBAR_BUTTON),
      showSakura: parseBooleanSetting(storage.get(APP_CONFIG.STORAGE_KEYS.SHOW_SAKURA), APP_CONFIG.DEFAULTS.SHOW_SAKURA),
      optionsStorageListener: null,
      optionsChromeStorageListener: null
    };
  },
  methods: {
    // 解析布尔设置
    parseBooleanSetting,
    
    // 处理时间显示开关变更
    handleTimeDisplayChange(value) {
      // 立即保存到本地存储
      storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_TIME_DISPLAY, value);
      // 立即通知新标签页
      notifyNewTab('SETTINGS_CHANGE', { 
        showTimeDisplay: value
      });
    },
    
    // 处理搜索框开关变更
    handleSearchBoxChange(value) {
      // 立即保存到本地存储
      storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_SEARCH_BOX, value);
      // 立即通知新标签页
      notifyNewTab('SETTINGS_CHANGE', { 
        showSearchBox: value
      });
    },
    
    // 处理搜索框大小变更
    handleSearchBoxSizeChange(value) {
      // 立即保存到本地存储
      storage.set(APP_CONFIG.STORAGE_KEYS.SEARCH_BOX_SIZE, value);
      // 立即通知新标签页
      notifyNewTab('SETTINGS_CHANGE', { 
        searchBoxSize: value
      });
    },
    
    // 处理底部书签栏显示变更
    handleBottomBookmarkBarChange(value) {
      // 立即保存到本地存储
      storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_BOTTOM_BOOKMARK_BAR, value);
      // 立即通知新标签页
      notifyNewTab('SETTINGS_CHANGE', { 
        showBottomBookmarkBar: value
      });
    },

    // 处理工具箱按钮显示变更
    handleToolbarButtonChange(value) {
      storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_TOOLBAR_BUTTON, value);
      notifyNewTab('SETTINGS_CHANGE', {
        showToolbarButton: value
      });
    },

    // 处理樱花特效开关
    handleSakuraChange(value) {
      storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_SAKURA, value);
      notifyNewTab('SETTINGS_CHANGE', {
        showSakura: value
      });
    },
    
    // 切换成员主题
    changeMemberTheme(memberName) {
      const member = this.members.find(m => m.name === memberName);
      if (!member) {
        this.$message.error('无效的成员选择');
        return;
      }
      
      this.selectedMember = memberName;
      try {
        storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER, memberName);
        notifyNewTab('THEME_CHANGE', {
          currentProject: this.currentProject,
          memberName
        });
      } catch (error) {
        console.error('保存主题设置失败:', error);
        this.$message.error('保存设置失败，请重试');
      }
    },
    
    // 保存设置
    saveSettings() {
      try {
        // 验证设置有效性
        const member = this.members.find(m => m.name === this.selectedMember);
        if (!member) {
          this.$message.error('无效的成员选择');
          return;
        }
        
        const validEngines = searchEngines.map(engine => engine.name);
        if (!validEngines.includes(this.defaultSearchEngine)) {
          this.$message.error('无效的搜索引擎选择');
          return;
        }
        
        // 保存设置
        storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER, this.selectedMember);
        storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_SEARCH_ENGINE, this.defaultSearchEngine);
        storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_TIME_DISPLAY, this.showTimeDisplay);
        storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_SEARCH_BOX, this.showSearchBox);
        storage.set(APP_CONFIG.STORAGE_KEYS.SEARCH_BOX_SIZE, this.searchBoxSize);
        storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_BOTTOM_BOOKMARK_BAR, this.showBottomBookmarkBar);
        storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_TOOLBAR_BUTTON, this.showToolbarButton);
        storage.set(APP_CONFIG.STORAGE_KEYS.SHOW_SAKURA, this.showSakura);
        
        // 保存自定义背景图
        if (this.customBgUrl) {
          storage.set(APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL, this.customBgUrl);
        } else {
          storage.remove(APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL);
        }
        
        // 通知新标签页主题与设置变更（职责分离：普通设置通知不携带企划）
        notifyNewTab('THEME_CHANGE', {
          currentProject: this.currentProject,
          memberName: this.selectedMember
        });
        this.notifyNewTabSettingsChange();
        
        this.$message.success('设置已保存');
      } catch (error) {
        console.error('保存设置失败:', error);
        this.$message.error('保存设置失败，请重试');
      }
    },
    
    // 重置设置（仅按白名单重置配置项，保护书签、已读记录、本地图库与当前企划）
    resetSettings() {
      this.$confirm('确定要重置所有设置吗？（书签与阅读记录将被保留）', '确认重置', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(() => {
        try {
          this.selectedMember = this.getDefaultMember();
          this.defaultSearchEngine = APP_CONFIG.DEFAULTS.SEARCH_ENGINE;
          this.customBgUrl = null;
          this.showTimeDisplay = APP_CONFIG.DEFAULTS.SHOW_TIME_DISPLAY;
          this.showSearchBox = APP_CONFIG.DEFAULTS.SHOW_SEARCH_BOX;
          this.searchBoxSize = APP_CONFIG.DEFAULTS.SEARCH_BOX_SIZE;
          this.showBottomBookmarkBar = APP_CONFIG.DEFAULTS.SHOW_BOTTOM_BOOKMARK_BAR;
          this.showToolbarButton = APP_CONFIG.DEFAULTS.SHOW_TOOLBAR_BUTTON;
          this.showSakura = APP_CONFIG.DEFAULTS.SHOW_SAKURA;

          storage.removeKeys(APP_CONFIG.RESETTABLE_SETTING_KEYS);
          notifyNewTab('THEME_CHANGE', {
            currentProject: this.currentProject,
            memberName: this.selectedMember
          });
          this.notifyNewTabSettingsChange();
          this.$message.success('设置已重置');
        } catch (error) {
          console.error('重置设置失败:', error);
          this.$message.error('重置设置失败，请重试');
        }
      }).catch(() => {
        this.$message.info('已取消重置');
      });
    },
    
    // 通知新标签页普通设置变更（严禁携带 currentProject，避免旧 Options 页回滚企划）
    notifyNewTabSettingsChange() {
      notifyNewTab('SETTINGS_CHANGE', { 
        defaultSearchEngine: this.defaultSearchEngine,
        customBgUrl: this.customBgUrl,
        showTimeDisplay: this.showTimeDisplay,
        showSearchBox: this.showSearchBox,
        searchBoxSize: this.searchBoxSize,
        showBottomBookmarkBar: this.showBottomBookmarkBar,
        showToolbarButton: this.showToolbarButton,
        showSakura: this.showSakura
      });
    },

    // 被动同步外部企划/成员变化（不回写存储）
    syncExternalProjectAndMember(project, memberName) {
      const nextProject = normalizeProject(project || this.currentProject);
      this.currentProject = nextProject;
      const validMembers = nextProject === 'shinymasu' ? shinymasuMembers : gakumasuMembers;
      if (memberName && validMembers.some(m => m.name === memberName)) {
        this.selectedMember = memberName;
      } else if (!validMembers.some(m => m.name === this.selectedMember)) {
        this.selectedMember = getDefaultMemberByProject(nextProject);
      }
    },
    
    // 获取当前企划的默认成员
    getDefaultMember() {
      return getDefaultMemberByProject(this.currentProject);
    },

    // 获取成员显示名称
    getMemberDisplayName(memberName) {
      const member = this.members.find(m => m.name === memberName);
      return member ? member.memberName : memberName;
    },
    
    // 获取成员项样式
    getMemberItemStyle(member) {
      const rgb = hexToRgb(member.color);
      return {
        borderColor: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`,
        backgroundColor: this.selectedMember === member.name 
          ? toRgba(rgb, 0.2)
          : 'rgba(255, 255, 255, 0.1)'
      };
    },
    
    // 图片上传前验证
    beforeBgUpload(file) {
      const isImage = file && typeof file.type === 'string' && file.type.startsWith('image/');
      if (!isImage) {
        this.$message.error('只能上传图片文件!');
        return false;
      }
      
      // 检查文件大小（允许恰好等于 MAX_FILE_SIZE）
      if (file.size > APP_CONFIG.UPLOAD.MAX_FILE_SIZE) {
        this.$message.error(`图片大小不能超过 ${APP_CONFIG.UPLOAD.MAX_FILE_SIZE / 1024 / 1024}MB!`);
        return false;
      }
      
      return true;
    },

    // 统一处理已校验的上传图片
    processUploadedFile(file) {
      if (!file || file.size > APP_CONFIG.UPLOAD.MAX_FILE_SIZE) {
        return;
      }
      if (file.size < APP_CONFIG.UPLOAD.COMPRESS_THRESHOLD) {
        this.processImage(file, 1.0, 0);
      } else {
        this.processImage(file, APP_CONFIG.UPLOAD.COMPRESS_QUALITY, 0);
      }
    },
    
    // 处理图片上传
    handleBgUpload(options) {
      this.processUploadedFile(options?.file);
    },
    
    // 处理图片压缩（带最大重试次数、最低质量下限、Blob 回收与容量异常捕获）
    processImage(file, quality, attempt = 0) {
      const MAX_ATTEMPTS = 6;
      const MIN_QUALITY = 0.2;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        this.$message.error('浏览器不支持图片处理');
        return;
      }

      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      const cleanup = () => {
        URL.revokeObjectURL(objectUrl);
      };

      img.onerror = () => {
        cleanup();
        this.$message.error('图片加载失败，请更换有效图片重试');
      };

      img.onload = () => {
        try {
          let { width, height } = img;
          const needsCompress = quality < 1.0 || attempt > 0;

          if (needsCompress) {
            const maxSize = APP_CONFIG.UPLOAD.MAX_IMAGE_WIDTH;
            if (width > maxSize) {
              height = Math.round((height * maxSize) / width);
              width = maxSize;
            }
          }

          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);

          // 小于压缩阈值的 PNG 保留透明通道，其余转 JPEG 以控制体积
          const preservePng = !needsCompress && file.type === 'image/png';
          const mimeType = preservePng ? 'image/png' : 'image/jpeg';
          const compressedDataUrl = preservePng
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL(mimeType, Math.max(quality, MIN_QUALITY));

          const compressedSizeBytes = compressedDataUrl.length * 0.75;
          if (compressedSizeBytes > APP_CONFIG.UPLOAD.COMPRESS_THRESHOLD) {
            if (attempt >= MAX_ATTEMPTS || quality <= MIN_QUALITY) {
              this.$message.error('图片压缩后仍超过存储限制，请选择更小的图片');
              return;
            }
            const nextQuality = Math.max(MIN_QUALITY, Number((quality * 0.7).toFixed(2)));
            this.processImage(file, nextQuality, attempt + 1);
            return;
          }

          try {
            storage.set(APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL, compressedDataUrl);
            this.customBgUrl = compressedDataUrl;
            this.notifyNewTabSettingsChange();
          } catch (storageError) {
            console.error('保存背景图失败（可能超出存储配额）:', storageError);
            this.$message.error('本地存储空间不足，请选择更小的背景图片');
          }
        } finally {
          cleanup();
        }
      };

      img.src = objectUrl;
    },
    
    // 删除自定义背景图
    removeCustomBg() {
      this.customBgUrl = null;
      storage.remove(APP_CONFIG.STORAGE_KEYS.CUSTOM_BG_URL);
      this.notifyNewTabSettingsChange();
    },
    
    // 更换自定义背景图
    changeCustomBg() {
      // 触发文件选择
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e) => {
        const file = e.target.files?.[0];
        if (file && this.beforeBgUpload(file)) {
          this.processUploadedFile(file);
        }
      };
      input.click();
    }
  },
  mounted() {
    // 确保选中的成员在列表中
    if (!this.members.find(m => m.name === this.selectedMember)) {
      this.selectedMember = this.getDefaultMember();
      storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER, this.selectedMember);
    }
    
    // 验证默认搜索引擎
    const validEngines = searchEngines.map(engine => engine.name);
    if (!validEngines.includes(this.defaultSearchEngine)) {
      this.defaultSearchEngine = APP_CONFIG.DEFAULTS.SEARCH_ENGINE;
      storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_SEARCH_ENGINE, APP_CONFIG.DEFAULTS.SEARCH_ENGINE);
    }

    // 订阅外部企划与主题变更，防止长开 Options 页面持有过期企划 (B-02)
    this.optionsStorageListener = (event) => {
      if (event.key === APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT) {
        this.syncExternalProjectAndMember(event.newValue, storage.get(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER));
      } else if (event.key === APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER && event.newValue) {
        this.syncExternalProjectAndMember(this.currentProject, event.newValue);
      }
    };
    window.addEventListener('storage', this.optionsStorageListener);

    if (typeof chrome !== 'undefined' && chrome?.storage?.onChanged) {
      this.optionsChromeStorageListener = (changes, namespace) => {
        if (namespace !== 'local') return;
        if (changes.project_change?.newValue) {
          const p = changes.project_change.newValue;
          this.syncExternalProjectAndMember(p.currentProject, p.memberName);
        } else if (changes.theme_change?.newValue) {
          const t = changes.theme_change.newValue;
          if (!t.currentProject || t.currentProject === this.currentProject) {
            this.syncExternalProjectAndMember(this.currentProject, t.memberName);
          }
        }
      };
      chrome.storage.onChanged.addListener(this.optionsChromeStorageListener);
    }
  },
  beforeUnmount() {
    if (this.optionsStorageListener) {
      window.removeEventListener('storage', this.optionsStorageListener);
      this.optionsStorageListener = null;
    }
    if (this.optionsChromeStorageListener && typeof chrome !== 'undefined' && chrome?.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(this.optionsChromeStorageListener);
      this.optionsChromeStorageListener = null;
    }
  },
  computed: {
    IMAGE_URL() {
      return this.currentProject === 'gakumasu' ? gakumasuImageUrl : shinymasuImageUrl;
    },
    HEAD_IMAGE_PREFIX() {
      return this.currentProject === 'gakumasu' ? gakumasuHeadImagePrefix : shinymasuHeadImagePrefix;
    },
    LOGO() {
      return this.currentProject === 'gakumasu' ? gakumasuLogo : shinymasuLogo;
    },
    // 应用配置
    APP_CONFIG() {
      return APP_CONFIG;
    },
    // 应用名称（从新配置）
    APP_NAME() {
      return this.currentProject === 'gakumasu' ? gakumasuAppName : shinymasuAppName;
    },
    
    // 成员列表
    members() {
      return this.currentProject === 'gakumasu' ? gakumasuMembers : shinymasuMembers;
    },
    
    // 搜索引擎列表
    searchEngines() {
      return searchEngines;
    },
    
    // 搜索框大小列表
    searchBoxSizes() {
      return searchBoxSizes;
    },
    
    // 当前成员主题样式
    currentMemberTheme() {
      const member = this.members.find(m => m.name === this.selectedMember);
      if (!member) return { color: '#667eea', bgImage: '' };
      
      const { r, g, b } = hexToRgb(member.color);
      
      return {
        color: `rgb(${r}, ${g}, ${b})`,
        bgImage: `/${this.IMAGE_URL}${member.name}.png`
      };
    },
    
    // 容器背景样式
    containerStyle() {
      return {
        backgroundImage: `url('${this.currentMemberTheme.bgImage}')`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat'
      };
    },
    
    // 头部样式
    headerStyle() {
      return {
        background: 'rgba(255, 255, 255, 0.08)',
        backdropFilter: 'blur(25px) saturate(1.8)',
        borderBottom: '1px solid rgba(255, 255, 255, 0.15)',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.2)',
        border: '1px solid rgba(255, 255, 255, 0.12)'
      };
    },
    
    // 主题预览边框样式
    themePreviewStyle() {
      return {
        borderColor: this.currentMemberTheme.color
      };
    }
  }
};
</script>

<style scoped>
/* 设置页面容器 */
.options-container {
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  position: relative;
}

/* 背景遮罩层 */
.options-container::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.3);
  z-index: 1;
}

/* 确保内容在遮罩层之上 */
.options-container > * {
  position: relative;
  z-index: 2;
}

/* 头部样式 */
.header {
  padding: 20px 40px;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(10px);
}

.logo-section {
  display: flex;
  align-items: center;
  gap: 16px;
}

.logo {
  width: 40px;
  height: 40px;
  border-radius: 8px;
}

.title {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: #1f2937;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.8);
}

/* 内容区域 */
.content {
  padding: 40px;
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* 设置卡片 */
.settings-card {
  background: rgba(255, 255, 255, 0.1) !important;
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.2) !important;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: #fff;
}

/* 当前主题预览区域 */
.current-theme-section {
  margin-bottom: 24px;
}

.current-theme-section h3 {
  margin: 0 0 12px 0;
  color: #fff;
  font-size: 14px;
  font-weight: 500;
}

.theme-preview {
  position: relative;
  height: 80px;
  border-radius: 12px;
  border: 2px solid;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(10px);
}

.theme-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.3);
}

.content-wrapper {
  display: flex;
  align-items: center;
  gap: 12px;
}

.theme-avatar {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.8);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
}

.theme-name {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: #fff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
}

/* 成员选择器区域 */
.member-selector h3 {
  margin: 0 0 16px 0;
  color: #fff;
  font-size: 14px;
  font-weight: 500;
}

.member-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
}

.member-item {
  display: flex;
  align-items: center;
  padding: 12px;
  border-radius: 8px;
  border: 2px solid;
  cursor: pointer;
  transition: all 0.3s ease;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(5px);
}

.member-content {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.member-item:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}

.member-item.active {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}

.member-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.8);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
}

.member-name {
  font-size: 14px;
  font-weight: 500;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
}

/* 设置项 */
.setting-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.setting-item:last-child {
  border-bottom: none;
}

.setting-label {
  font-size: 14px;
  color: #fff;
  font-weight: 500;
}

/* 自定义背景图设置 */
.custom-bg-container {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.bg-uploader {
  width: 200px;
  height: 120px;
  border: 2px dashed rgba(255, 255, 255, 0.3);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(5px);
  cursor: pointer;
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.bg-uploader:hover {
  border-color: rgba(255, 255, 255, 0.5);
  background: rgba(255, 255, 255, 0.15);
  transform: translateY(-2px);
}

.upload-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.bg-uploader-icon {
  font-size: 24px;
  color: rgba(255, 255, 255, 0.7);
}

.upload-text {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  font-weight: 500;
}

.upload-hint {
  font-size: 10px;
  color: rgba(255, 255, 255, 0.5);
  font-weight: 400;
  margin-top: 4px;
  text-align: center;
}

/* Element Plus 上传组件样式覆盖 */
:deep(.bg-uploader) {
  width: 200px;
  height: 120px;
  display: block;
}

:deep(.bg-uploader .el-upload) {
  width: 100%;
  height: 100%;
  display: block;
}

:deep(.bg-uploader .el-upload-dragger) {
  width: 100%;
  height: 100%;
  border: none;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  cursor: pointer;
}

:deep(.bg-uploader .el-upload-dragger:hover) {
  background: transparent;
}

.bg-preview-container {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 200px;
}

.bg-preview {
  width: 200px;
  height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px dashed rgba(255, 255, 255, 0.3);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(5px);
  overflow: hidden;
}

.bg-preview-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.bg-actions {
  display: flex;
  justify-content: center;
  gap: 8px;
}

/* 关于内容 */
.about-content p {
  margin: 8px 0;
  color: #fff;
  font-size: 14px;
}

/* 底部操作区域 */
.footer {
  padding: 20px 40px;
  background: rgba(0, 0, 0, 0.1);
  backdrop-filter: blur(10px);
}

.footer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

/* Element Plus 组件样式覆盖 */
:deep(.el-divider) {
  border-color: rgba(0, 0, 0, 0.1);
  margin: 16px 0;
}

:deep(.el-card__header) {
  background: rgba(255, 255, 255, 0.1) !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.2) !important;
}

:deep(.el-card__body) {
  background: transparent !important;
  color: #fff !important;
}

:deep(.el-select .el-input__wrapper) {
  background: rgba(255, 255, 255, 0.1) !important;
  border: 1px solid rgba(255, 255, 255, 0.3) !important;
  color: #fff !important;
}

:deep(.el-select .el-input__inner) {
  color: #fff !important;
}

:deep(.el-switch__core) {
  background: rgba(255, 255, 255, 0.2) !important;
}

:deep(.el-input-number .el-input__wrapper) {
  background: rgba(255, 255, 255, 0.1) !important;
  border: 1px solid rgba(255, 255, 255, 0.3) !important;
}

:deep(.el-input-number .el-input__inner) {
  color: #fff !important;
}

:deep(.el-button) {
  border-radius: 8px;
}

</style>
