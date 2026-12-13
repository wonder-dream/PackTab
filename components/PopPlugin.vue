<template>
  <main class="popup" :style="backdropStyle">
    <div class="panel">
      <header>
        <el-icon class="mark"><Collection /></el-icon>
        <strong>PackTab</strong>
        <button v-if="hasPacks" class="settings-link" @click="openPage('options.html#appearance')">
          <el-icon><Setting /></el-icon> 外观设置
        </button>
      </header>
      <template v-if="hasPacks">
        <label class="pack">
          <span>当前资源包</span>
          <select :value="currentProject" :title="currentPack?.name" @change="selectPack($event.target.value)">
            <option v-for="pack in allPacks" :key="pack.id" :value="pack.id">{{ pack.name }}</option>
          </select>
        </label>
        <div class="caption">主题角色 <span>{{ members.length }}</span></div>
        <ThemePicker :members="members" :selected="selectedMember" :asset-url="assetUrl" @select="selectTheme" />
        <div class="actions">
          <button @click="focusMode"><el-icon><Aim /></el-icon>{{ newTabId == null ? '专注新标签页' : '切换专注' }}</button>
          <button class="primary" @click="openPage('options.html#packs')">资源包工作台 ↗</button>
        </div>
      </template>
      <template v-else>
        <p>从一张壁纸开始，或导入资源包，为新标签页换上喜欢的主题。</p>
        <button class="primary" @click="openPage('options.html#packs')">打开资源包工作台 →</button>
        <button class="settings-link" @click="openPage('options.html#appearance')">打开设置页</button>
      </template>
    </div>
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { Aim, Collection, Setting } from '@element-plus/icons-vue'
import { usePackSelection } from '/src/packs/usePackSelection.js'
import ThemePicker from './ThemePicker.vue'

const { allPacks, hasPacks, currentProject, currentPack, members, selectedMember, backdropStyle,
  assetUrl, selectTheme, selectPack } = usePackSelection()
const extension = globalThis.chrome
const newTabId = ref(null)

// 不读取普通网页内容；只判断当前标签是否承载本扩展的新标签页。
onMounted(async () => {
  if (!extension?.runtime?.getContexts || !extension.tabs?.query) return
  try {
    const [tab] = await extension.tabs.query({ active: true, currentWindow: true })
    if (tab?.id == null) return
    const contexts = await extension.runtime.getContexts({ tabIds: [tab.id] })
    const page = extension.runtime.getURL('newtab.html')
    if (contexts.some(ctx => ctx.documentUrl?.split('#')[0] === page)) newTabId.value = tab.id
  } catch {
    // 旧版浏览器直接打开专注新标签页。
  }
})

async function focusMode() {
  if (newTabId.value != null) {
    try {
      const response = await extension.runtime.sendMessage({ type: 'TOGGLE_ZEN', tabId: newTabId.value })
      if (response?.toggled) {
        window.close()
        return
      }
    } catch {
      // 原标签页已关闭时仍可新开。
    }
  }
  await openPage('newtab.html#zen')
}

async function openPage(path) {
  const url = extension?.runtime?.getURL?.(path) ?? path
  try {
    if (extension?.tabs?.create) await extension.tabs.create({ url })
    else window.open(url, '_blank', 'noopener')
  } catch {
    window.open(url, '_blank', 'noopener')
  }
  window.close()
}
</script>

<style scoped>
:global(body) { display: block; margin: 0; min-height: 0; }
:global(#app) { padding: 0; margin: 0; text-align: left; }
.popup {
  box-sizing: border-box;
  width: 340px;
  padding: 10px;
  color: #f5faf9;
  font: 13px/1.6 'Avenir Next', 'PingFang SC', 'Microsoft YaHei UI', sans-serif;
  --theme-width: 124px;
}
.panel {
  padding: 16px;
  border: 1px solid #ffffff36;
  border-radius: 20px;
  background: linear-gradient(145deg, #1c3942de, #101e2deb);
  box-shadow: inset 0 1px #ffffff18, 0 4px 16px #0002;
  backdrop-filter: blur(20px);
}
header, .pack, .caption, .actions, button { display: flex; align-items: center; gap: 8px; }
header { margin-bottom: 16px; }
.mark { padding: 6px; background: #aff3dd; color: #153930; font-size: 19px; border-radius: 10px; }
strong { font: 700 22px Georgia, serif; }
p { color: #d3e0e3; margin: 0 0 18px; line-height: 1.8; }
.pack, .caption { justify-content: space-between; font-size: 12px; color: #cedcde; }
select { width: 202px; padding: 8px; border: 1px solid #ffffff30; border-radius: 9px; color: white; background: #ffffff0f; cursor: pointer; }
option { color: white; background: #182e38; }
.caption { margin: 14px 3px 5px; }
.actions { padding-top: 14px; margin-top: 12px; border-top: 1px solid #ffffff24; }
button { flex: 1; justify-content: center; padding: 10px 6px; color: inherit; font: inherit; background: #ffffff14; border: 1px solid #ffffff24; border-radius: 11px; cursor: pointer; }
button:hover { background: #ffffff24; }
.settings-link { background: transparent; border-color: transparent; color: #cbede6; }
header .settings-link { padding: 4px; margin-left: auto; flex: none; }
.panel > button { width: 100%; }
.panel > .settings-link { margin-top: 6px; padding: 6px; }
.primary { color: #113b31; background: #aff3dd; font-weight: 650; }
.primary:hover { background: #d3fff1; }
</style>
