<template>
  <el-card class="pack-studio-card" shadow="hover">
    <template #header>
      <div class="card-header">
        <span>资源包工作台</span>
        <div class="studio-toolbar">
          <span class="storage-usage">IndexedDB 资产占用：{{ storageUsageText }}</span>
          <input ref="zipInput" type="file" accept=".zip" hidden @change="importZip" />
          <el-button size="small" :loading="importing" :disabled="transferBusy" @click="$refs.zipInput.click()">
            导入 .zip 资源包
          </el-button>
          <el-button size="small" :disabled="importing" @click="remoteVisible = true">远程资源包源</el-button>
          <slot name="extra-actions"></slot>
          <el-button type="primary" size="small" @click="openCreateDialog">新建资源包</el-button>
        </div>
      </div>
    </template>

    <div v-if="packs.length" class="pack-grid">
      <div
        v-for="pack in packs"
        :key="pack.id"
        class="pack-card"
        :class="{ active: pack.id === currentProject }"
      >
        <div class="pack-head">
          <div class="pack-logo-wrap">
            <img
              v-if="isImageVisible(assetUrl(pack.assets.logo))"
              :src="assetUrl(pack.assets.logo)"
              class="pack-logo"
              alt=""
              draggable="false"
              @error="markImageBroken(assetUrl(pack.assets.logo))"
            />
            <span v-else class="pack-logo-fallback">{{ pack.shortName?.slice(0, 2) || '包' }}</span>
          </div>
          <div class="pack-title">
            <div class="pack-name" :title="pack.name">{{ pack.name }}</div>
            <div class="pack-meta">
              <el-tag size="small" :type="pack.source === 'builtin' ? 'info' : 'success'" effect="plain">
                {{ pack.source === 'builtin' ? '内置' : '自定义' }}
              </el-tag>
              <span class="pack-version">v{{ pack.version }}</span>
              <span class="pack-theme-count">{{ pack.themes?.length || 0 }} 个主题</span>
              <el-tag v-if="pack.id === currentProject" size="small" type="warning" effect="dark">当前</el-tag>
            </div>
          </div>
        </div>

        <div class="pack-theme-strip">
          <div
            v-for="theme in (pack.themes || []).slice(0, 8)"
            :key="theme.id"
            class="theme-chip"
            :title="theme.displayName"
          >
            <img
              v-if="isImageVisible(assetUrl(theme.avatar))"
              :src="assetUrl(theme.avatar)"
              alt=""
              draggable="false"
              @error="markImageBroken(assetUrl(theme.avatar))"
            />
            <span v-else class="theme-chip-fallback" :style="{ background: theme.color || '#667eea' }"></span>
          </div>
          <span v-if="(pack.themes?.length || 0) > 8" class="theme-more">+{{ pack.themes.length - 8 }}</span>
        </div>

        <div class="pack-actions">
          <el-button size="small" :disabled="pack.id === currentProject" @click="setCurrentPack(pack)">
            设为当前
          </el-button>
          <el-button size="small" @click="clonePack(pack)">克隆为自定义</el-button>
          <el-button size="small" :loading="exportingId === pack.id" :disabled="transferBusy" @click="exportZip(pack)">
            导出 .zip
          </el-button>
          <el-button
            v-if="pack.source !== 'builtin'"
            size="small"
            type="primary"
            plain
            @click="openEditDialog(pack)"
          >
            编辑
          </el-button>
          <el-button
            v-if="pack.source !== 'builtin'"
            size="small"
            type="danger"
            plain
            @click="deletePack(pack)"
          >
            删除
          </el-button>
        </div>
      </div>
    </div>
    <el-empty v-else description="暂无资源包" :image-size="72" />

    <el-dialog v-model="remoteVisible" title="远程资源包源" width="min(680px, 92vw)">
      <form class="remote-source" @submit.prevent="loadRemoteIndex">
        <el-input v-model="indexUrl" aria-label="远程 pack-index.json URL" placeholder="https://…/pack-index.json"
          :disabled="loadingIndex || !!installingId" clearable />
        <el-button native-type="submit" type="primary" :loading="loadingIndex" :disabled="!indexUrl.trim() || !!installingId">
          加载索引
        </el-button>
      </form>
      <el-alert v-if="indexError" type="error" :title="indexError" :closable="false" show-icon />
      <template v-if="remoteIndex">
        <strong>{{ remoteIndex.name }} · {{ remoteIndex.packs.length }} 个资源包</strong>
        <el-empty v-if="!remoteIndex.packs.length" description="该源暂无资源包" :image-size="64" />
        <div class="remote-list">
          <div v-for="entry in remoteIndex.packs" :key="entry.id" class="remote-entry">
            <div>
              <strong>{{ entry.name }}（{{ entry.shortName }}）</strong>
              <div class="remote-meta">v{{ entry.version }} · {{ entry.author || '作者未知' }} · {{ entry.sizeBytes == null ? '体积未知' : formatBytes(entry.sizeBytes) }}</div>
              <div>{{ entry.description || '暂无简介' }}</div>
            </div>
            <el-button size="small" type="primary" plain :loading="installingId === entry.id"
              :disabled="transferBusy || remoteAction(entry) === 'ID 冲突'" @click="installEntry(entry)">
              {{ remoteAction(entry) }}
            </el-button>
          </div>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="dialogVisible"
      :title="isNewPack ? '新建资源包' : '编辑资源包'"
      width="min(880px, 94vw)"
      class="pack-dialog"
      :append-to-body="false"
      :close-on-click-modal="false"
      @closed="onDialogClosed"
    >
      <div v-if="draft" class="pack-editor">
        <el-alert
          v-if="saveErrors.length"
          type="error"
          :closable="false"
          show-icon
          class="save-errors"
        >
          <div v-for="(error, index) in saveErrors" :key="index">{{ error }}</div>
        </el-alert>

        <el-form label-width="104px" label-position="left">
          <div class="form-grid">
            <el-form-item label="名称">
              <el-input v-model="draft.name" maxlength="128" placeholder="资源包名称" />
            </el-form-item>
            <el-form-item label="短名称">
              <el-input v-model="draft.shortName" maxlength="64" placeholder="短名称" />
            </el-form-item>
            <el-form-item label="版本">
              <el-input v-model="draft.version" maxlength="64" placeholder="1.0.0" />
            </el-form-item>
            <el-form-item label="作者">
              <el-input v-model="draft.author" maxlength="128" placeholder="作者（可选）" />
            </el-form-item>
            <el-form-item label="默认主题">
              <el-select v-model="draft.defaultThemeId" placeholder="选择默认主题" style="width: 100%">
                <el-option
                  v-for="theme in draft.themes"
                  :key="theme.id"
                  :label="theme.displayName || theme.id"
                  :value="theme.id"
                />
              </el-select>
            </el-form-item>
          </div>

          <div class="asset-row">
            <div class="asset-field">
              <span class="asset-label">Logo</span>
              <div class="asset-preview logo">
                <img
                  v-if="isImageVisible(assetUrl(draft.assets.logo))"
                  :src="assetUrl(draft.assets.logo)"
                  alt=""
                  @error="markImageBroken(assetUrl(draft.assets.logo))"
                />
                <span v-else class="asset-placeholder">无</span>
              </div>
              <el-button size="small" :disabled="uploading" @click="pickImage('logo')">上传 Logo</el-button>
            </div>
            <div class="asset-field">
              <span class="asset-label">标题图</span>
              <div class="asset-preview title">
                <img
                  v-if="isImageVisible(assetUrl(draft.assets.title))"
                  :src="assetUrl(draft.assets.title)"
                  alt=""
                  @error="markImageBroken(assetUrl(draft.assets.title))"
                />
                <span v-else class="asset-placeholder">无</span>
              </div>
              <el-button size="small" :disabled="uploading" @click="pickImage('title')">上传标题图</el-button>
            </div>
          </div>
        </el-form>

        <el-divider content-position="left">能力开关</el-divider>
        <el-form label-width="104px" label-position="left">
          <el-form-item label="动态 Feeds">
            <el-switch v-model="draft.capabilities.feeds.enabled" />
          </el-form-item>
          <div class="form-grid">
            <el-form-item label="动态名称">
              <el-input v-model="draft.capabilities.feeds.label" maxlength="64" placeholder="动态" />
            </el-form-item>
            <el-form-item label="官方链接">
              <el-input v-model="draft.capabilities.feeds.officialLink" placeholder="https://..." />
            </el-form-item>
            <el-form-item label="动态接口">
              <el-input v-model="draft.capabilities.feeds.endpoint" placeholder="/TwitterController/getTwitterContent" />
            </el-form-item>
          </div>

          <el-form-item label="活动 Events">
            <el-switch v-model="draft.capabilities.events.enabled" />
          </el-form-item>
          <div class="form-grid">
            <el-form-item label="活动名称">
              <el-input v-model="draft.capabilities.events.label" maxlength="64" placeholder="活动" />
            </el-form-item>
            <el-form-item label="活动接口">
              <el-input v-model="draft.capabilities.events.endpoint" placeholder="/AsobiTicketController/getLiveInfoList" />
            </el-form-item>
          </div>

          <el-form-item label="默认特效">
            <el-select v-model="draft.capabilities.effects.defaultEffect" style="width: 220px">
              <el-option label="无特效" value="none" />
              <el-option label="樱花飘落" value="sakura" />
            </el-select>
          </el-form-item>
        </el-form>

        <el-divider content-position="left">主题项（{{ draft.themes.length }}）</el-divider>
        <div class="theme-editor-list">
          <div
            v-for="(theme, index) in draft.themes"
            :key="`${theme.id}-${index}`"
            class="theme-editor-item"
          >
            <div class="theme-editor-head">
              <span class="theme-editor-title">#{{ index + 1 }} {{ theme.displayName || theme.id }}</span>
              <el-button
                size="small"
                type="danger"
                plain
                :disabled="draft.themes.length <= 1"
                @click="removeTheme(index)"
              >
                删除主题
              </el-button>
            </div>

            <el-form label-width="88px" label-position="left">
              <div class="form-grid">
                <el-form-item label="ID">
                  <el-input v-model="theme.id" maxlength="64" placeholder="theme-id" />
                </el-form-item>
                <el-form-item label="显示名称">
                  <el-input v-model="theme.displayName" maxlength="128" />
                </el-form-item>
                <el-form-item label="分组">
                  <el-input v-model="theme.group" maxlength="64" placeholder="可选" />
                </el-form-item>
                <el-form-item label="主题色">
                  <el-color-picker v-model="theme.color" />
                </el-form-item>
                <el-form-item label="外链">
                  <el-input v-model="theme.link" placeholder="https://..." />
                </el-form-item>
                <el-form-item label="Feed Key">
                  <el-input v-model="theme.feedKey" maxlength="128" placeholder="twitter 账号" />
                </el-form-item>
              </div>

              <div class="asset-row">
                <div class="asset-field">
                  <span class="asset-label">头像</span>
                  <div class="asset-preview avatar">
                    <img
                      v-if="isImageVisible(assetUrl(theme.avatar))"
                      :src="assetUrl(theme.avatar)"
                      alt=""
                      @error="markImageBroken(assetUrl(theme.avatar))"
                    />
                    <span v-else class="asset-placeholder">无</span>
                  </div>
                  <el-button size="small" :disabled="uploading" @click="pickImage('avatar', theme)">
                    上传头像
                  </el-button>
                </div>
                <div class="asset-field">
                  <span class="asset-label">壁纸</span>
                  <div class="asset-preview wallpaper">
                    <img
                      v-if="isImageVisible(assetUrl(theme.wallpaper))"
                      :src="assetUrl(theme.wallpaper)"
                      alt=""
                      @error="markImageBroken(assetUrl(theme.wallpaper))"
                    />
                    <span v-else class="asset-placeholder">无</span>
                  </div>
                  <el-button size="small" :disabled="uploading" @click="pickImage('wallpaper', theme)">
                    上传壁纸
                  </el-button>
                </div>
              </div>
            </el-form>
          </div>
        </div>
        <el-button class="add-theme-btn" plain @click="addTheme">+ 添加主题项</el-button>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="savePack">保存资源包</el-button>
        </div>
      </template>
    </el-dialog>
  </el-card>
</template>

<script>
import {
  APP_CONFIG
} from '/src/utils/appConfig.js'
import {
  storage,
  notifyNewTab
} from '/src/utils/util.js'
import { getAppPackRegistry } from '/src/packs/builtinPacks'
import {
  AssetUrlPool,
  MAX_PACK_ZIP_BYTES,
  importPackFromZip,
  exportPackToZip,
  fetchRemotePackIndex,
  installRemotePack,
  putAssetBlob,
  deleteAssetBlob,
  deleteAssetsByPrefix,
  getStorageUsageBytes,
  formatBytes,
  compressImageBlob,
  clonePackToCustom,
  uniquePackId,
  createEmptyCustomPackDraft as createEmptyPack
} from '/src/framework/index'

const INDEX_URL_KEY = 'packStudio.lastIndexUrl';

export default {
  name: 'PackStudio',
  props: { activeProject: String },
  emits: ['selected'],
  data() {
    return {
      packs: [],
      importing: false,
      exportingId: '',
      installingId: '',
      remoteVisible: false,
      loadingIndex: false,
      indexUrl: '',
      remoteIndex: null,
      indexError: '',
      currentProject: '',
      storageUsageBytes: 0,
      urls: {},
      brokenImageUrls: {},
      resolvedKeys: [],
      dialogVisible: false,
      isNewPack: false,
      originalPack: null,
      draft: null,
      saving: false,
      uploading: false,
      savedInSession: false,
      saveErrors: []
    };
  },
  watch: {
    activeProject(value) {
      if (value !== undefined) this.currentProject = value;
    },
    indexUrl(value) {
      this.remoteIndex = null;
      this.indexError = '';
      try {
        localStorage.setItem(INDEX_URL_KEY, value.trim());
      } catch (error) {
        console.warn('无法保存资源包源地址', error);
      }
    }
  },
  computed: {
    transferBusy() {
      return this.importing || !!this.exportingId || !!this.installingId;
    },
    storageUsageText() {
      return formatBytes(this.storageUsageBytes);
    }
  },
  created() {
    try {
      this.indexUrl = localStorage.getItem(INDEX_URL_KEY) || '';
    } catch (error) {
      console.warn('无法读取资源包源地址', error);
    }
    this.registry = getAppPackRegistry();
    this.pool = new AssetUrlPool();
    this.unsubscribe = null;
    this.disposed = false;
  },
  async mounted() {
    try {
      await this.registry.init();
    } catch (error) {
      console.warn('自定义资源包加载失败', error);
    }
    if (this.disposed) return;
    this.unsubscribe = this.registry.subscribe(() => {
      this.refreshPacks();
    });
    await this.refreshPacks();
  },
  beforeUnmount() {
    this.disposed = true;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.pool.releaseAll();
    this.urls = {};
    this.resolvedKeys = [];
  },
  methods: {
    formatBytes,

    async finishImport(result) {
      if (!result.ok || !result.manifest) throw new Error(result.errors?.[0] || '资源包安装失败');
      notifyNewTab('PACKS_CHANGE', { packId: result.manifest.id });
      if (this.disposed) return;
      await this.refreshPacks();
      this.$message.success(`已安装「${result.manifest.name}」`);
    },

    async importZip(event) {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file || this.transferBusy) return;
      this.importing = true;
      try {
        if (file.size > MAX_PACK_ZIP_BYTES) throw new Error(`压缩包不能超过 ${formatBytes(MAX_PACK_ZIP_BYTES)}`);
        await this.registry.init();
        const buf = await file.arrayBuffer();
        const result = await importPackFromZip(new Uint8Array(buf), this.registry, { onIdConflict: 'rename' });
        await this.finishImport(result);
      } catch (error) {
        this.$message.error(error?.message || '导入失败');
      } finally {
        this.importing = false;
      }
    },

    async exportZip(pack) {
      if (this.transferBusy) return;
      this.exportingId = pack.id;
      try {
        const bytes = await exportPackToZip(pack, {
          requireBuiltinAssets: true,
          fetchBuiltinAsset: path => fetch(this.assetUrl({ type: 'builtin', path })).then(r => r.ok ? r.blob() : null)
        });
        const link = document.createElement('a');
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
        try {
          link.href = url;
          link.download = `${pack.id}.zip`;
          document.body.appendChild(link);
          link.click();
        } finally {
          link.remove();
          URL.revokeObjectURL(url);
        }
      } catch (error) {
        this.$message.error(error?.message || '导出失败');
      } finally {
        this.exportingId = '';
      }
    },

    async loadRemoteIndex() {
      const url = this.indexUrl.trim();
      if (!url || this.loadingIndex || this.installingId) return;
      this.loadingIndex = true;
      this.remoteIndex = null;
      this.indexError = '';
      try {
        await this.registry.init();
        const result = await fetchRemotePackIndex(url);
        if (!result.ok) throw new Error(result.error);
        this.remoteIndex = result.index;
      } catch (error) {
        this.indexError = error?.message || '加载索引失败';
      } finally {
        this.loadingIndex = false;
      }
    },

    remoteAction(entry, pack = this.packs.find(item => item.id === entry.id)) {
      if (!pack) return '安装';
      return pack.source === 'remote' && pack.remoteMeta?.indexUrl === this.indexUrl.trim() ? '更新' : 'ID 冲突';
    },

    async installEntry(entry) {
      if (this.transferBusy) return;
      this.installingId = entry.id;
      try {
        const existing = this.registry.getPackById(entry.id);
        if (this.remoteAction(entry, existing) === 'ID 冲突') {
          throw new Error('不能覆盖本地包或其他来源的资源包');
        }
        const result = await installRemotePack(entry, this.registry, {
          indexUrl: this.indexUrl.trim(),
          expectedPack: existing,
          onIdConflict: existing ? 'overwrite' : 'reject'
        });
        await this.finishImport(result);
      } catch (error) {
        this.$message.error(error?.message || '安装失败');
      } finally {
        this.installingId = '';
      }
    },

    async refreshPacks() {
      this.brokenImageUrls = {};
      this.packs = this.registry.getAllPacks();
      this.currentProject = this.activeProject ?? storage.getString(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT)
        ?? APP_CONFIG.DEFAULTS.CURRENT_PROJECT;
      await this.syncAssets();
      await this.refreshStorageUsage();
    },

    async refreshStorageUsage() {
      try {
        this.storageUsageBytes = await getStorageUsageBytes();
      } catch (error) {
        console.warn('读取存储占用失败', error);
        this.storageUsageBytes = 0;
      }
    },

    assetUrl(asset) {
      if (!asset) return '';
      if (asset.type === 'builtin') {
        const path = String(asset.path || '').replace(/^\/+/, '');
        return path ? '/' + path : '';
      }
      if (asset.type === 'url') return asset.url;
      return this.urls[asset.key] || '';
    },

    // 图片加载失败后隐藏，回退到文字/色块占位，避免破图。
    isImageVisible(url) {
      return Boolean(url) && !this.brokenImageUrls[url];
    },

    markImageBroken(url) {
      if (!url) return;
      this.brokenImageUrls[url] = true;
    },

    async resolveKey(key) {
      if (!key || this.urls[key]) return;
      try {
        const url = await this.pool.resolve({ type: 'idb', key });
        if (url) this.urls[key] = url;
      } catch (error) {
        console.warn('资源预览加载失败', key, error);
      }
    },

    // 收集当前界面引用的 IDB 资源，释放不再使用的 ObjectURL。
    async syncAssets() {
      const refs = [];
      for (const pack of this.packs) {
        refs.push(pack.assets?.logo, pack.assets?.title);
        for (const theme of pack.themes || []) refs.push(theme.avatar);
      }
      if (this.dialogVisible && this.draft) {
        refs.push(this.draft.assets?.logo, this.draft.assets?.title);
        for (const theme of this.draft.themes || []) refs.push(theme.avatar, theme.wallpaper);
      }

      const nextKeys = [...new Set(
        refs.filter((ref) => ref && ref.type === 'idb').map((ref) => ref.key)
      )];
      for (const key of this.resolvedKeys) {
        if (!nextKeys.includes(key)) {
          this.pool.release(key);
          delete this.urls[key];
        }
      }
      this.resolvedKeys = nextKeys;
      await Promise.all(nextKeys.map((key) => this.resolveKey(key)));
    },

    setCurrentPack(pack) {
      const defaultTheme = this.registry.getDefaultTheme(pack.id) || pack.themes?.[0];
      storage.set(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT, pack.id);
      if (defaultTheme) storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER, defaultTheme.id);
      this.currentProject = pack.id;
      this.$emit('selected', pack.id, defaultTheme?.id);
      notifyNewTab('PROJECT_CHANGE', {
        currentProject: pack.id,
        memberName: defaultTheme?.id
      });
      this.$message.success(`已切换到「${pack.name}」`);
    },

    async clonePack(pack) {
      try {
        const manifest = await clonePackToCustom(pack, this.packs.map((item) => item.id));
        const result = await this.registry.upsertCustomPack(manifest);
        if (!result.ok) {
          this.$message.error(result.errors?.join('；') || '克隆失败');
          return;
        }
        notifyNewTab('PACKS_CHANGE', { packId: manifest.id });
        this.$message.success('已克隆为自定义资源包');
      } catch (error) {
        console.error('克隆资源包失败', error);
        this.$message.error('克隆资源包失败');
      }
    },

    deletePack(pack) {
      this.$confirm(
        `确定删除资源包「${pack.name}」吗？其关联的本地资源文件也会被清理。`,
        '删除资源包',
        { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
      ).then(async () => {
        const wasActive = this.currentProject === pack.id;
        const result = await this.registry.removeCustomPack(pack.id);
        if (!result.ok) {
          this.$message.error(result.reason || '删除失败');
          return;
        }

        // removeCustomPack 在通知订阅者之后才清理资产，此处再刷新一次占用统计。
        await this.refreshStorageUsage();

        // 删除通知会先更新父页面的 activeProject，不能再靠当前高亮判断被删包。
        const saved = storage.getString(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT);
        if (saved === pack.id || (!saved && wasActive)) {
          const fallback = this.registry.getPackById(APP_CONFIG.DEFAULTS.CURRENT_PROJECT)
            || this.registry.getDefaultPack();
          if (fallback) {
            const theme = this.registry.getDefaultTheme(fallback.id) || fallback.themes?.[0];
            storage.set(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT, fallback.id);
            if (theme) storage.set(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER, theme.id);
            this.currentProject = fallback.id;
            this.$emit('selected', fallback.id, theme?.id);
            notifyNewTab('PROJECT_CHANGE', {
              currentProject: fallback.id,
              memberName: theme?.id
            });
          } else {
            storage.remove(APP_CONFIG.STORAGE_KEYS.CURRENT_PROJECT);
            storage.remove(APP_CONFIG.STORAGE_KEYS.DEFAULT_MEMBER);
            this.currentProject = '';
            this.$emit('selected', '');
            notifyNewTab('PROJECT_CHANGE', { currentProject: '' });
          }
        }

        notifyNewTab('PACKS_CHANGE', { packId: pack.id });
        this.$message.success('资源包已删除');
      }).catch(() => {});
    },

    openCreateDialog() {
      const id = uniquePackId(`custom-pack-${Date.now().toString(36)}`, this.packs.map((pack) => pack.id));
      this.isNewPack = true;
      this.originalPack = null;
      this.draft = createEmptyPack(id);
      this.savedInSession = false;
      this.saveErrors = [];
      this.normalizeDraft();
      this.dialogVisible = true;
      this.$nextTick(() => this.syncAssets());
    },

    openEditDialog(pack) {
      if (pack.source === 'builtin') return;
      this.isNewPack = false;
      this.originalPack = pack;
      this.draft = JSON.parse(JSON.stringify(pack));
      this.savedInSession = false;
      this.saveErrors = [];
      this.normalizeDraft();
      this.dialogVisible = true;
      this.$nextTick(() => this.syncAssets());
    },

    normalizeDraft() {
      const draft = this.draft;
      if (!draft) return;
      draft.author = draft.author || '';
      draft.shortName = draft.shortName || draft.name || draft.id;
      draft.version = draft.version || '1.0.0';
      draft.assets = draft.assets || {};
      draft.assets.logo = draft.assets.logo || { type: 'idb', key: `pack:${draft.id}:logo` };
      draft.assets.title = draft.assets.title || { type: 'idb', key: `pack:${draft.id}:title` };

      const capabilities = draft.capabilities || {};
      const feeds = capabilities.feeds || {};
      const events = capabilities.events || {};
      const effects = capabilities.effects || {};
      draft.capabilities = {
        ...capabilities,
        feeds: {
          enabled: feeds.enabled === true,
          label: feeds.label || '',
          officialLink: feeds.officialLink || '',
          endpoint: feeds.endpoint || ''
        },
        events: {
          enabled: events.enabled === true,
          label: events.label || '',
          endpoint: events.endpoint || ''
        },
        effects: {
          defaultEffect: effects.defaultEffect || 'none'
        }
      };

      draft.themes = (draft.themes || []).map((theme) => ({
        ...theme,
        group: theme.group || '',
        link: theme.link || '',
        feedKey: theme.feedKey || '',
        color: theme.color || '#667eea',
        avatar: theme.avatar || { type: 'idb', key: `pack:${draft.id}:theme:${theme.id}:avatar` },
        wallpaper: theme.wallpaper || { type: 'idb', key: `pack:${draft.id}:theme:${theme.id}:wallpaper` }
      }));
      if (!draft.themes.length) {
        draft.themes.push({
          id: 'default',
          displayName: '默认主题',
          color: '#667eea',
          group: '',
          link: '',
          feedKey: '',
          avatar: { type: 'idb', key: `pack:${draft.id}:theme:default:avatar` },
          wallpaper: { type: 'idb', key: `pack:${draft.id}:theme:default:wallpaper` }
        });
      }
      if (!draft.themes.some((theme) => theme.id === draft.defaultThemeId)) {
        draft.defaultThemeId = draft.themes[0].id;
      }
    },

    addTheme() {
      if (!this.draft) return;
      const taken = this.draft.themes.map((theme) => theme.id);
      let index = taken.length + 1;
      while (taken.includes(`theme-${index}`)) index += 1;
      const id = `theme-${index}`;
      this.draft.themes.push({
        id,
        displayName: '新主题',
        color: '#667eea',
        group: '',
        link: '',
        feedKey: '',
        avatar: { type: 'idb', key: `pack:${this.draft.id}:theme:${id}:avatar` },
        wallpaper: { type: 'idb', key: `pack:${this.draft.id}:theme:${id}:wallpaper` }
      });
      this.$nextTick(() => this.syncAssets());
    },

    removeTheme(index) {
      if (!this.draft || this.draft.themes.length <= 1) return;
      const [removed] = this.draft.themes.splice(index, 1);
      if (this.draft.defaultThemeId === removed.id) {
        this.draft.defaultThemeId = this.draft.themes[0]?.id;
      }
      this.syncAssets();
    },

    assetKeyFor(kind, theme) {
      const packId = this.draft.id;
      if (kind === 'logo') return `pack:${packId}:logo`;
      if (kind === 'title') return `pack:${packId}:title`;
      return `pack:${packId}:theme:${theme.id}:${kind}`;
    },

    pickImage(kind, theme) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = () => {
        const file = input.files?.[0];
        if (file) this.uploadImage(file, kind, theme);
      };
      input.click();
    },

    async uploadImage(file, kind, theme) {
      if (!this.draft) return;
      if (!String(file.type || '').startsWith('image/')) {
        this.$message.error('只能上传图片文件');
        return;
      }
      if (file.size > APP_CONFIG.UPLOAD.MAX_FILE_SIZE) {
        this.$message.error(`图片大小不能超过 ${APP_CONFIG.UPLOAD.MAX_FILE_SIZE / 1024 / 1024}MB`);
        return;
      }

      this.uploading = true;
      try {
        const isWallpaper = kind === 'wallpaper';
        const blob = await compressImageBlob(file, {
          maxWidth: isWallpaper ? APP_CONFIG.UPLOAD.MAX_IMAGE_WIDTH : 512,
          quality: APP_CONFIG.UPLOAD.COMPRESS_QUALITY,
          maxBytes: isWallpaper ? 2 * 1024 * 1024 : 512 * 1024
        });
        const key = this.assetKeyFor(kind, theme);
        await putAssetBlob(key, blob);
        // 同一 IDB 键被覆盖时必须丢弃旧 ObjectURL，否则预览仍是旧图。
        this.pool.release(key);
        delete this.urls[key];
        const ref = { type: 'idb', key };

        if (kind === 'logo') this.draft.assets.logo = ref;
        else if (kind === 'title') this.draft.assets.title = ref;
        else if (kind === 'avatar') theme.avatar = ref;
        else if (kind === 'wallpaper') theme.wallpaper = ref;

        await this.syncAssets();
        await this.refreshStorageUsage();
        this.$message.success('图片已保存');
      } catch (error) {
        console.error('上传图片失败', error);
        this.$message.error(error?.message || '图片处理失败');
      } finally {
        this.uploading = false;
      }
    },

    buildManifestPayload() {
      const raw = JSON.parse(JSON.stringify(this.draft));
      raw.source = 'local';
      raw.schemaVersion = 1;
      raw.themes = raw.themes.map((theme) => ({
        ...theme,
        color: theme.color || '#667eea'
      }));
      return raw;
    },

    async savePack() {
      if (!this.draft) return;
      if (!this.draft.themes.length) {
        this.saveErrors = ['至少需要一个主题项'];
        return;
      }
      if (!this.draft.themes.some((theme) => theme.id === this.draft.defaultThemeId)) {
        this.draft.defaultThemeId = this.draft.themes[0].id;
      }

      this.saving = true;
      this.saveErrors = [];
      try {
        const result = await this.registry.upsertCustomPack(this.buildManifestPayload());
        if (!result.ok) {
          this.saveErrors = result.errors || ['资源包校验失败'];
          this.$message.error('资源包校验失败，请检查表单');
          return;
        }
        await this.cleanupRemovedAssets(this.originalPack, result.manifest);
        this.savedInSession = true;
        this.dialogVisible = false;
        notifyNewTab('PACKS_CHANGE', { packId: result.manifest.id });
        this.$message.success('资源包已保存');
        await this.refreshPacks();
      } catch (error) {
        console.error('保存资源包失败', error);
        this.$message.error('保存资源包失败');
      } finally {
        this.saving = false;
      }
    },

    collectIdbKeys(pack) {
      const keys = new Set();
      const push = (ref) => {
        if (ref && ref.type === 'idb' && ref.key) keys.add(ref.key);
      };
      push(pack?.assets?.logo);
      push(pack?.assets?.title);
      for (const theme of pack?.themes || []) {
        push(theme.avatar);
        push(theme.wallpaper);
      }
      return keys;
    },

    // 保存成功后清理不再被引用的旧资源，避免 IndexedDB 中留下孤儿 Blob。
    async cleanupRemovedAssets(original, saved) {
      if (!original || !saved) return;
      const before = this.collectIdbKeys(original);
      const after = this.collectIdbKeys(saved);
      for (const key of before) {
        if (after.has(key) || !key.startsWith(`pack:${saved.id}:`)) continue;
        try {
          await deleteAssetBlob(key);
        } catch (error) {
          console.warn('清理旧资源失败', key, error);
        }
      }
    },

    async onDialogClosed() {
      if (this.isNewPack && !this.savedInSession && this.draft?.id) {
        try {
          await deleteAssetsByPrefix(`pack:${this.draft.id}:`);
        } catch (error) {
          console.warn('清理未保存资源失败', error);
        }
      }
      this.draft = null;
      this.originalPack = null;
      this.saveErrors = [];
      await this.syncAssets();
      await this.refreshStorageUsage();
    }
  }
};
</script>

<style scoped>
/* 与 Options.vue 一致的透明毛玻璃卡片 */
.pack-studio-card {
  background: rgba(255, 255, 255, 0.1) !important;
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.2) !important;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 16px;
  font-weight: 600;
  color: #fff;
}

.studio-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.storage-usage {
  font-size: 12px;
  font-weight: 400;
  color: rgba(255, 255, 255, 0.75);
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.pack-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
  gap: 16px;
}

.pack-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(6px);
  transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
}

.pack-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.22);
}

.pack-card.active {
  border-color: rgba(255, 208, 120, 0.85);
  box-shadow: 0 0 0 1px rgba(255, 208, 120, 0.35), 0 8px 22px rgba(0, 0, 0, 0.25);
}

.pack-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.pack-logo-wrap {
  width: 48px;
  height: 48px;
  flex: 0 0 48px;
  border-radius: 10px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
}

.pack-logo {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pack-logo-fallback {
  color: #fff;
  font-size: 14px;
  font-weight: 600;
}

.pack-title {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pack-name {
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pack-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
}

.pack-theme-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-height: 28px;
}

.theme-chip {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(255, 255, 255, 0.12);
}

.theme-chip img,
.theme-chip-fallback {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.theme-more {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
}

.pack-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: auto;
}

.remote-source,
.remote-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.remote-source { margin-bottom: 18px; }
.remote-list { max-height: 52vh; overflow-y: auto; margin-top: 10px; }
.remote-entry {
  padding: 14px 4px;
  border-top: 1px solid var(--el-border-color-lighter);
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.remote-meta { margin: 4px 0; font-size: 12px; color: var(--el-text-color-regular); }

/* 编辑弹窗 */
.pack-editor {
  max-height: 64vh;
  overflow-y: auto;
  padding-right: 6px;
}

.save-errors {
  margin-bottom: 12px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
  gap: 0 18px;
}

.asset-row {
  display: flex;
  gap: 22px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.asset-field {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.asset-label {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.82);
}

.asset-preview {
  width: 132px;
  height: 72px;
  border-radius: 8px;
  border: 1px dashed rgba(255, 255, 255, 0.35);
  background: rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.asset-preview.avatar {
  width: 64px;
  height: 64px;
  border-radius: 50%;
}

.asset-preview.logo {
  width: 72px;
  height: 72px;
}

.asset-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.asset-placeholder {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.5);
}

.theme-editor-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.theme-editor-item {
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 10px;
  padding: 12px 14px 4px;
  background: rgba(255, 255, 255, 0.05);
}

.theme-editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.theme-editor-title {
  color: #fff;
  font-size: 13px;
  font-weight: 600;
}

.add-theme-btn {
  margin-top: 12px;
  width: 100%;
  border-style: dashed;
}

/* 对话框毛玻璃与文字配色 */
:deep(.pack-dialog) {
  background: rgba(32, 34, 50, 0.92);
  backdrop-filter: blur(22px);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 14px;
}

:deep(.pack-dialog .el-dialog__title),
:deep(.pack-dialog .el-dialog__headerbtn .el-dialog__close) {
  color: #fff;
}

:deep(.pack-dialog .el-form-item__label) {
  color: rgba(255, 255, 255, 0.82);
}

:deep(.pack-dialog .el-input__wrapper) {
  background: rgba(255, 255, 255, 0.1);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.2) inset;
}

:deep(.pack-dialog .el-input__inner) {
  color: #fff;
}

:deep(.pack-dialog .el-divider__text) {
  color: rgba(255, 255, 255, 0.85);
  background: rgba(32, 34, 50, 0.92);
}

:deep(.pack-dialog .el-divider) {
  border-color: rgba(255, 255, 255, 0.16);
}

:deep(.pack-dialog .el-dialog__body) {
  color: #fff;
}

/* 卡片内 Element Plus 透明化 */
:deep(.el-card__header) {
  background: rgba(255, 255, 255, 0.08) !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.18) !important;
}

:deep(.el-card__body) {
  background: transparent !important;
  color: #fff !important;
}

:deep(.el-empty__description p) {
  color: rgba(255, 255, 255, 0.7);
}

:deep(.el-tag) {
  border-radius: 6px;
}
</style>
