<template>
  <div class="settings">
    <div class="scenery" :style="backdropStyle" aria-hidden="true"></div>
    <div class="shell">
      <aside class="glass">
        <div class="brand"><el-icon><Collection /></el-icon> PackTab</div>
        <nav aria-label="设置分类">
          <a v-for="tab in tabs" :key="tab.id" :href="`#${tab.id}`" :aria-current="active.id === tab.id ? 'page' : undefined">
            <el-icon><component :is="tab.icon" /></el-icon>{{ tab.label }}
          </a>
        </nav>
      </aside>

      <main>
        <header>
          <div><small>PACKTAB &nbsp; / &nbsp; 设置中心</small><h1>{{ active.label }}</h1></div>
          <span v-if="['appearance', 'layout'].includes(active.id)" class="status">自动保存</span>
        </header>
        <template v-if="active.id === 'appearance'">
          <section class="glass">
            <template v-if="hasPacks">
              <div class="row">
                <h2><label for="pack-select">当前资源包</label></h2>
                <select id="pack-select" :value="currentProject" @change="selectPack($event.target.value)">
                  <option v-for="pack in allPacks" :key="pack.id" :value="pack.id">{{ pack.name }}</option>
                </select>
              </div>
              <ThemePicker :members="members" :selected="selectedMember" :asset-url="assetUrl" @select="selectTheme" />
            </template>
            <div v-else class="row">
              <div><h2>使用默认背景</h2><p>还没有资源包。新建或导入一个包，即可切换角色主题。</p></div>
              <a class="action primary" href="#packs">打开资源包工作台 →</a>
            </div>
          </section>

          <section class="glass">
            <div class="row">
              <div><h2>自定义壁纸</h2><p>可拖入图片，最大 {{ upload.MAX_FILE_SIZE / 1024 / 1024 }} MB。自定义壁纸优先于主题。</p></div>
              <div class="actions">
                <input ref="imageInput" type="file" accept="image/*" hidden @change="pickWallpaper" />
                <button v-if="settings.customBgUrl" class="action" @click="clearWallpaper">清除</button>
                <button class="action primary" @click="imageInput.click()">{{ settings.customBgUrl ? '更换' : '上传' }}壁纸</button>
              </div>
            </div>
            <div class="preview" @dragover.prevent @drop.prevent="setWallpaper($event.dataTransfer.files[0])">
              <div class="picture" :style="previewStyle"></div>
              <div class="shade" :style="{ opacity: settings.bgDimOpacity }"></div>
              <span>12:30</span><small>背景预览</small>
            </div>
            <label class="row slider">
              背景压暗遮罩
              <input type="range" min="0" max="70" step="5" :value="Math.round(settings.bgDimOpacity * 100)"
                @input="save(keys.BG_DIM_OPACITY, $event.target.valueAsNumber / 100)" />
              <output>{{ Math.round(settings.bgDimOpacity * 100) }}%</output>
            </label>
            <label class="row slider">
              背景模糊度
              <input type="range" min="0" max="20" step="1" :value="settings.bgBlurPx"
                @input="save(keys.BG_BLUR_PX, $event.target.valueAsNumber)" />
              <output>{{ settings.bgBlurPx }}px</output>
            </label>
            <div class="row">樱花飘落特效
              <el-switch aria-label="樱花飘落特效" :model-value="settings.showSakura" @change="save(keys.SHOW_SAKURA, $event)" />
            </div>
          </section>
        </template>

        <template v-if="active.id === 'layout'">
          <section v-for="group in groups" :key="group.title" class="glass">
            <h2>{{ group.title }}</h2>
            <fieldset v-if="group.layouts">
              <legend>快捷方式布局</legend>
              <div class="layouts">
                <label v-for="layout in QUICK_LINKS_LAYOUTS" :key="layout.name" :title="layout.description">
                  <input type="radio" name="layout" :value="layout.name" :checked="settings.quickLinksLayout === layout.name"
                    @change="chooseLayout(layout.name)" />
                  <span class="mini" :class="layout.name" aria-hidden="true"><i v-for="n in 9" :key="n"></i></span>
                  {{ layout.displayName }}
                </label>
              </div>
            </fieldset>
            <div v-for="item in group.fields" :key="item.key" class="row">
              <label :for="item.key">{{ item.label }}</label>
              <select v-if="item.options" :id="item.key" :value="settings[item.key]" @change="save(item.key, $event.target.value)">
                <option v-for="option in item.options" :key="option.name" :value="option.name">{{ option.displayName }}</option>
              </select>
              <input v-else-if="item.placeholder" :id="item.key" type="text" :placeholder="item.placeholder" :value="settings[item.key]"
                @change="save(item.key, $event.target.value.trim())" @keydown.enter="!$event.isComposing && $event.target.blur()" />
              <el-switch v-else :id="item.key" :aria-label="item.label" :model-value="settings[item.key]" @change="save(item.key, $event)" />
            </div>
          </section>
        </template>

        <PackStudio v-show="active.id === 'packs'" :active-project="currentProject" @selected="syncSelection" />

        <template v-if="active.id === 'backup'">
          <section class="glass">
            <h2>数据备份</h2>
            <p>备份设置、书签、待办和搜索历史。资源包请在工作台单独导出。</p>
            <div class="row">
              <label><input v-model="includeCustomBg" type="checkbox" /> 包含自定义壁纸</label>
              <div class="actions">
                <button class="action primary" :disabled="restoring" @click="downloadBackup">导出备份</button>
                <input ref="backupInput" type="file" accept=".json,application/json" hidden @change="restoreBackup" />
                <button class="action" :disabled="restoring" @click="backupInput.click()">导入恢复</button>
              </div>
            </div>
            <p v-if="summary" role="status">{{ summary }}</p>
            <div class="row">
              <div><strong>重置外观与布局设置</strong><p>清除自定义壁纸，保留书签、待办、搜索历史、阅读记录、本地图库与资源包。</p></div>
              <button class="action danger" :disabled="restoring" @click="resetSettings">重置设置</button>
            </div>
          </section>
          <section class="glass">
            <h2>快捷键速查</h2>
            <div v-for="[shortcut, description] in shortcuts" :key="shortcut" class="row">{{ description }}<kbd>{{ shortcut }}</kbd></div>
          </section>
          <section class="glass row">
            <h2>关于 PackTab <small>v{{ APP_CONFIG.VERSION }}</small></h2>
            <a :href="`mailto:${APP_CONFIG.CONTACT_EMAIL}`">{{ APP_CONFIG.CONTACT_EMAIL }}</a>
          </section>
        </template>
      </main>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Box, Collection, Grid, Picture, FolderOpened } from '@element-plus/icons-vue'
import PackStudio from '/components/PackStudio.vue'
import ThemePicker from '/components/ThemePicker.vue'
import { usePackSelection } from '/src/packs/usePackSelection.js'
import { resolveCapabilities } from '/src/framework/index'
import { APP_CONFIG, QUICK_LINKS_LAYOUTS, searchBoxSizes, searchEngines } from '/src/utils/appConfig.js'
import { exportUserBackup, importUserBackup } from '/src/utils/backupStore.js'
import { notifyNewTab, parseBooleanSetting, storage } from '/src/utils/util.js'

const { STORAGE_KEYS: keys, DEFAULTS: defaults, UPLOAD: upload } = APP_CONFIG
const { allPacks, hasPacks, currentProject, currentPack, selectedMember, members, assetUrl,
  backdropStyle, syncSelection, selectPack, selectTheme } = usePackSelection()
const tabs = [
  { id: 'appearance', label: '外观与背景', icon: Picture },
  { id: 'layout', label: '布局与组件', icon: Grid },
  { id: 'packs', label: '资源包工作台', icon: Box },
  { id: 'backup', label: '数据备份与关于', icon: FolderOpened }
]
const active = shallowRef(tabs[0])
function readTab() {
  active.value = tabs.find(tab => tab.id === location.hash.slice(1)) || tabs[0]
  window.scrollTo(0, 0)
  requestAnimationFrame(() => document.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
}
const groups = [
  { title: '时钟与问候', fields: [
    { key: keys.SHOW_TIME_DISPLAY, label: '显示时钟' },
    { key: keys.CLOCK_24H, label: '24 小时制' },
    { key: keys.CLOCK_SHOW_SECONDS, label: '显示秒数' },
    { key: keys.SHOW_GREETING, label: '显示时段问候' },
    { key: keys.USER_NAME, label: '昵称', placeholder: '希望怎么称呼你？' }
  ] },
  { title: '搜索栏', fields: [
    { key: keys.SHOW_SEARCH_BOX, label: '显示搜索框' },
    { key: keys.DEFAULT_SEARCH_ENGINE, label: '默认搜索引擎', options: searchEngines },
    { key: keys.SEARCH_BOX_SIZE, label: '搜索框尺寸', options: searchBoxSizes }
  ] },
  { title: '快捷方式与生产力', layouts: true, fields: [
    { key: keys.SHOW_TODO_WIDGET, label: '显示待办小组件' },
    { key: keys.SHOW_DAILY_QUOTE, label: '显示每日一言' },
    { key: keys.CUSTOM_QUOTE, label: '自定义一言', placeholder: '留空则每日自动轮换' },
    { key: keys.SHOW_TOOLBAR_BUTTON, label: '显示工具箱入口' }
  ] }
]
const shortcuts = [['/', '聚焦搜索框'], ['Tab', '在搜索框内切换搜索引擎'], ['Alt + Z', '切换专注模式'], ['Esc', '退出专注模式或关闭弹窗']]

// 仅构造普通设置快照，资源包与角色走独立消息通道。
const settings = reactive({})
const options = { defaultSearchEngine: searchEngines, searchBoxSize: searchBoxSizes, quickLinksLayout: QUICK_LINKS_LAYOUTS }
function readSetting(name) {
  const key = keys[name]
  const raw = storage.getString(key)
  const fallback = name === 'SHOW_SAKURA' ? resolveCapabilities(currentPack.value).effects.defaultEffect === 'sakura'
    : name === 'DEFAULT_SEARCH_ENGINE' ? defaults.SEARCH_ENGINE : defaults[name]
  if (typeof fallback === 'boolean') return parseBooleanSetting(raw, fallback)
  if (typeof fallback === 'number') {
    const value = raw?.trim() ? Number(raw) : fallback
    return Number.isFinite(value) ? Math.max(0, Math.min(name === 'BG_DIM_OPACITY' ? 0.7 : 20, value)) : fallback
  }
  if (options[key]) return options[key].some(item => item.name === raw) ? raw : fallback
  return raw ?? fallback ?? null
}
const fields = Object.keys(keys).filter(name => name !== 'DEFAULT_MEMBER' && name !== 'CURRENT_PROJECT'
  && APP_CONFIG.RESETTABLE_SETTING_KEYS.includes(keys[name]))
function refreshSettings(changedKey) {
  for (const name of fields) {
    if (!changedKey || keys[name] === changedKey) settings[keys[name]] = readSetting(name)
  }
}
refreshSettings()
watch(currentPack, () => refreshSettings(keys.SHOW_SAKURA))
function onStorage(event) {
  if (!event.key || event.key === keys.CUSTOM_BG_URL) wallpaperRequest++
  refreshSettings(event.key)
}
onMounted(() => {
  readTab()
  window.addEventListener('hashchange', readTab)
  window.addEventListener('storage', onStorage)
})
onBeforeUnmount(() => {
  wallpaperRequest++
  window.removeEventListener('hashchange', readTab)
  window.removeEventListener('storage', onStorage)
})

function save(key, value) {
  if (!Object.hasOwn(settings, key)) return
  try {
    storage.set(key, value)
    settings[key] = value
    notifyNewTab('SETTINGS_CHANGE', { [key]: value })
  } catch {
    ElMessage.error('保存失败，请检查本地存储空间或选择更小的图片')
  }
}
function chooseLayout(layout) {
  // 兼容曾经关闭过底部书签栏的用户。
  if (layout === 'dock' && !settings.showBottomBookmarkBar) save(keys.SHOW_BOTTOM_BOOKMARK_BAR, true)
  save(keys.QUICK_LINKS_LAYOUT, layout)
}

const imageInput = ref(null)
const previewStyle = computed(() => ({
  ...(settings.customBgUrl ? { backgroundImage: `url(${JSON.stringify(settings.customBgUrl)})`, backgroundSize: 'cover', backgroundPosition: 'center' } : backdropStyle.value),
  filter: `blur(${settings.bgBlurPx}px)`
}))
let wallpaperRequest = 0
function clearWallpaper() {
  wallpaperRequest++
  save(keys.CUSTOM_BG_URL, null)
}
function pickWallpaper(event) {
  const file = event.target.files[0]
  event.target.value = ''
  setWallpaper(file)
}
async function setWallpaper(file) {
  if (!file) return
  if (!file.type.startsWith('image/')) return ElMessage.error('请选择图片文件')
  if (file.size > upload.MAX_FILE_SIZE) return ElMessage.error(`图片不能超过 ${upload.MAX_FILE_SIZE / 1024 / 1024} MB`)
  const request = ++wallpaperRequest
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (request !== wallpaperRequest) return
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error()
    let quality = file.size < upload.COMPRESS_THRESHOLD ? 1 : upload.COMPRESS_QUALITY
    for (let attempt = 0; attempt <= 6; attempt++) {
      const compress = quality < 1 || attempt > 0
      const scale = compress ? Math.min(1, upload.MAX_IMAGE_WIDTH / image.naturalWidth) : 1
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      const mime = !compress && file.type === 'image/png' ? 'image/png' : 'image/jpeg'
      const data = canvas.toDataURL(mime, quality)
      if (data === 'data:,') throw new Error()
      if (data.length * 0.75 <= upload.COMPRESS_THRESHOLD) return save(keys.CUSTOM_BG_URL, data)
      if (quality <= 0.2) break
      quality = Math.max(0.2, Number((quality * 0.7).toFixed(2)))
    }
    ElMessage.error('压缩后仍超过存储限制，请选择更小的图片')
  } catch {
    ElMessage.error('无法处理图片，请更换有效图片后重试')
  } finally {
    URL.revokeObjectURL(url)
  }
}

const includeCustomBg = ref(true)
const backupInput = ref(null)
const restoring = ref(false)
const summary = ref('')
function downloadBackup() {
  try {
    const backup = exportUserBackup({ includeCustomBg: includeCustomBg.value })
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    try {
      link.href = url
      link.download = `packtab-backup-${new Date().toLocaleDateString('sv-SE')}.json`
      link.click()
      ElMessage.success('备份已生成，开始下载')
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  } catch (error) {
    ElMessage.error(`导出失败：${error.message}`)
  }
}
function syncRestoredSettings(previousProject) {
  wallpaperRequest++
  syncSelection()
  refreshSettings()
  const selection = { currentProject: currentProject.value, memberName: selectedMember.value }
  if (previousProject !== currentProject.value) notifyNewTab('PROJECT_CHANGE', selection)
  else if (selectedMember.value) notifyNewTab('THEME_CHANGE', selection)
  notifyNewTab('SETTINGS_CHANGE', { ...settings })
}
async function confirmAction(message, action) {
  return ElMessageBox.confirm(message, action, { type: 'warning', confirmButtonText: action, cancelButtonText: '取消' })
    .then(() => true, () => false)
}
async function restoreBackup(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file || restoring.value) return
  if (!/\.json$/i.test(file.name)) return ElMessage.error('请选择 .json 备份文件')
  if (!await confirmAction('将覆盖备份中包含的设置、书签、待办和搜索历史，建议先导出当前数据。', '确认恢复')) return
  restoring.value = true
  summary.value = ''
  try {
    const text = await file.text()
    const previous = currentProject.value
    const result = await importUserBackup(text)
    if (!result.ok) {
      ElMessage.error(result.error)
      return
    }
    syncRestoredSettings(previous)
    const { settingsCount, bookmarksCount, todosCount, searchHistoryCount } = result.summary
    summary.value = `已恢复 ${settingsCount} 项设置、${bookmarksCount} 个书签、${todosCount} 条待办、${searchHistoryCount} 条搜索历史。`
    ElMessage.success(summary.value)
  } catch (error) {
    ElMessage.error(`恢复失败：${error.name === 'QuotaExceededError' ? '本地存储空间不足' : error.message}`)
  } finally {
    restoring.value = false
  }
}
async function resetSettings() {
  if (!await confirmAction('将重置主题、壁纸和布局设置。书签、待办、搜索历史和资源包不会被删除。', '确认重置')) return
  try {
    storage.removeKeys(APP_CONFIG.RESETTABLE_SETTING_KEYS)
    syncRestoredSettings(currentProject.value)
    summary.value = ''
    ElMessage.success('外观与布局已重置')
  } catch (error) {
    ElMessage.error(`重置失败：${error.message}`)
  }
}
</script>

<style scoped>
.settings {
  --mint: #aff3dd;
  --line: #ffffff20;
  --soft: #cedcde;
  isolation: isolate;
  min-height: 100vh;
  color: #f8fbfa;
  accent-color: var(--mint);
  font: 14px/1.6 'Avenir Next', 'PingFang SC', 'Microsoft YaHei UI', sans-serif;
  background: #13262e;
}
.scenery, .settings::before { position: fixed; inset: 0; z-index: -2; }
.settings::before { content: ''; z-index: -1; background: linear-gradient(120deg, #081a26b8, #10242d77 65%, #07192096); }
.shell {
  max-width: 1090px;
  margin: auto;
  padding: clamp(24px, 6vh, 72px) 28px 64px;
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 32px;
  align-items: start;
}
.glass, main :deep(.pack-studio-card) {
  background: #11262fd4 !important;
  border: 1px solid #ffffff28;
  border-radius: 22px;
  box-shadow: 0 18px 54px #06172326, inset 0 1px #ffffff0c;
  backdrop-filter: blur(24px) saturate(120%);
}
aside { position: sticky; top: 24px; padding: 14px; z-index: 1; }
.brand { display: flex; align-items: center; gap: 10px; font: 700 24px Georgia, serif; padding: 12px 12px 24px; }
.brand .el-icon { padding: 6px; border-radius: 10px; background: var(--mint); color: #173931; font-size: 20px; }
nav { display: grid; gap: 5px; }
nav a { display: flex; align-items: center; gap: 12px; padding: 13px; border-radius: 12px; color: var(--soft); white-space: nowrap; }
nav .el-icon { font-size: 18px; }
nav a[aria-current] { background: #aff3dd21; color: var(--mint); font-weight: 650; box-shadow: inset 3px 0 var(--mint); }
main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
header, .row, .actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
header { padding: 0 6px; text-shadow: 0 2px 12px #001723b3; }
h1, h2, p { margin: 0; }
h1 { font-size: 28px; letter-spacing: .03em; }
h2 { font-size: 17px; }
small { font: 600 11px/1.6 'Avenir Next', sans-serif; letter-spacing: .14em; }
.status { background: #102f32bb; padding: 5px 12px; font-size: 12px; border-radius: 20px; color: var(--mint); }
.status::before { content: '●'; margin-right: 6px; font-size: 9px; }
section.glass { padding: 20px 26px; --el-switch-on-color: #26866f; }
p { font-size: 13px; color: var(--soft); margin-top: 5px; }
.row { min-height: 36px; padding: 12px 0; }
.row:first-child { padding-top: 0; }
.row:last-child { padding-bottom: 0; }
.row + .row { border-top: 1px solid var(--line); }
.row > div:first-child:not(.actions) { flex: 1 1 220px; }
a { color: var(--mint); text-decoration: none; }
a[href^='mailto']:hover { text-decoration: underline; }
.action, select, input[type=text], kbd {
  box-sizing: border-box;
  font: inherit;
  padding: 8px 14px;
  color: inherit;
  background: #ffffff0f;
  border: 1px solid #ffffff30;
  border-radius: 10px;
}
.action, select, input[type=range], nav a { cursor: pointer; }
select, input[type=text] { width: min(100%, 240px); color-scheme: dark; }
option { background: #173039; }
input::placeholder { color: #b0c1c7; }
kbd { padding: 2px 10px; font-family: Consolas, monospace; box-shadow: 0 2px #ffffff26; }
.danger { color: #ffc2b9; }
.action:hover, nav a:hover, .layouts label:hover { background-color: #ffffff20; }
.primary { background: var(--mint); color: #113b31; font-weight: 650; }
.primary:hover { background: #d3fff1; }
:focus-visible { outline: 2px solid var(--mint); outline-offset: 2px; }
.preview { height: 172px; border-radius: 16px; overflow: hidden; position: relative; isolation: isolate; display: grid; place-content: center; text-align: center; margin: 6px 0; text-shadow: 0 2px 12px #0009; }
.picture, .shade { position: absolute; inset: 0; z-index: -1; background: #000 center/cover; }
.picture { z-index: -2; inset: -12px; }
.preview span { font: 300 46px/1.2 'Avenir Next', 'Segoe UI', sans-serif; }
.slider { display: grid; grid-template-columns: minmax(96px, 1fr) minmax(50px, 2fr) 44px; }
.slider input { width: 100%; min-width: 0; margin: 0; }
output { text-align: right; color: var(--mint); font-variant-numeric: tabular-nums; }
fieldset { margin: 12px 0 6px; padding: 0; border: none; min-width: 0; }
.layouts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 10px; }
.layouts label { position: relative; padding: 14px 4px; font-size: 13px; border: 1px solid var(--line); border-radius: 14px; cursor: pointer; text-align: center; }
.layouts label:has(:checked) { background: #aff3dd14; border-color: var(--mint); color: var(--mint); }
.layouts input { position: absolute; top: 6px; right: 6px; }
.mini { display: grid; width: 60px; height: 38px; margin: 6px auto; border: 1px solid #ffffff60; border-radius: 6px; grid-template-columns: repeat(3, 5px); gap: 3px; place-content: center; }
.mini i { background: currentColor; height: 5px; border-radius: 2px; }
.mini.dock { grid-template-columns: repeat(5, 5px); align-content: end; padding-bottom: 4px; height: 34px; }
.dock i:nth-child(n+6), .hidden i { display: none; }
main :deep(.pack-studio-card) { backdrop-filter: none; overflow: visible; }
main :deep(.el-card__header) { border-radius: 22px 22px 0 0; }
@media (max-width: 820px) {
  .shell { grid-template-columns: minmax(0, 1fr); padding: 12px 14px 36px; gap: 18px; }
  aside { top: 6px; padding: 6px; }
  .brand { display: none; }
  nav { display: flex; overflow-x: auto; scrollbar-width: thin; }
  nav a { gap: 6px; padding: 10px; flex: 1 0 auto; justify-content: center; }
  nav a[aria-current] { box-shadow: inset 0 -2px var(--mint); }
  section.glass { padding: 16px; }
}
@media (max-width: 480px) {
  nav .el-icon { display: none; }
  select, input[type=text] { width: 100%; }
  .layouts { gap: 5px; }
  .layouts label { padding-top: 22px; font-size: 12px; }
  .slider { gap: 5px; }
}
@media (prefers-reduced-motion: no-preference) {
  section.glass { animation: enter .24s ease-out; }
  @keyframes enter { from { opacity: 0; transform: translateY(5px); } }
}
</style>
