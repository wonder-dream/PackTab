<template>
  <div v-if="visible" class="switcher-modal" @click="$emit('close')">
    <div class="switcher-content" :style="backgroundStyle" @click.stop>
      <header class="switcher-header">
        <div class="header-left">
          <button
            v-if="showBack"
            class="icon-btn"
            type="button"
            title="返回工具箱"
            @click="$emit('back')"
          >
            <img :src="backIcon" alt="返回" class="back-icon" draggable="false" />
          </button>
          <div class="header-titles">
            <h3>主题与角色</h3>
            <span v-if="currentPack" class="header-sub">
              {{ currentPack.name }}
              <template v-if="activeMember">
                ·
                <i class="color-dot" :style="{ backgroundColor: '#' + activeMember.color }"></i>
                {{ activeMember.memberName }}
              </template>
            </span>
          </div>
        </div>
        <div class="header-actions">
          <button
            class="manage-btn"
            type="button"
            title="前往资源包工作台导入或管理资源包"
            @click="$emit('open-packs')"
          >
            管理资源包 ↗
          </button>
          <button class="close-btn" type="button" title="关闭 (Esc)" @click="$emit('close')">×</button>
        </div>
      </header>

      <div v-if="packs.length" class="switcher-body">
        <!-- 第一层：企划 / 资源包横向切换条 -->
        <section class="section-block" aria-label="选择企划资源包">
          <div class="section-head">
            <span class="section-label">企划 / 资源包</span>
            <span class="section-count">{{ packs.length }} 个已安装</span>
          </div>
          <div class="pack-strip" role="tablist" aria-label="已安装资源包">
            <button
              v-for="pack in packs"
              :key="pack.id"
              type="button"
              role="tab"
              class="pack-card"
              :aria-selected="currentProject === pack.id"
              :class="{ active: currentProject === pack.id }"
              @click="$emit('select-pack', pack.id)"
            >
              <img
                v-if="pack.assets?.logo"
                :src="assetUrl(pack.assets.logo)"
                :alt="pack.shortName || pack.name"
                class="pack-logo"
                draggable="false"
              />
              <div class="pack-meta">
                <span class="pack-name">{{ pack.shortName || pack.name }}</span>
                <span class="pack-sub">{{ pack.themes?.length || 0 }} 位角色</span>
              </div>
              <span v-if="currentProject === pack.id" class="pack-check" aria-hidden="true">✓</span>
            </button>
          </div>
        </section>

        <!-- 第二层：当前企划下的角色主题网格 -->
        <section class="section-block members-section" aria-label="选择展示角色">
          <div class="section-head">
            <span class="section-label">
              展示角色
              <span class="section-count-inline">({{ filteredMembers.length }}/{{ members.length }})</span>
            </span>
            <div v-if="members.length > 6" class="member-search">
              <input
                v-model.trim="query"
                type="search"
                class="search-input"
                placeholder="筛选角色名称…"
                aria-label="筛选角色名称"
              />
            </div>
          </div>

          <div v-if="filteredMembers.length" class="member-grid" role="group" aria-label="角色列表">
            <button
              v-for="member in filteredMembers"
              :key="member.name"
              type="button"
              class="member-card"
              :class="{ active: selectedMember === member.name }"
              :aria-pressed="selectedMember === member.name"
              :style="memberCardStyle(member)"
              @click="$emit('select-member', member.name)"
            >
              <el-avatar
                :size="40"
                :src="assetUrl(member.avatar)"
                :style="{ backgroundColor: '#' + member.color }"
                class="member-avatar"
              >
                {{ member.memberName.slice(0, 1) }}
              </el-avatar>
              <div class="member-info">
                <span class="member-name" :title="member.memberName">{{ member.memberName }}</span>
                <span class="member-swatch">
                  <i class="color-dot" :style="{ backgroundColor: '#' + member.color }"></i>
                  <span class="swatch-label">{{ selectedMember === member.name ? '当前使用' : '点击切换' }}</span>
                </span>
              </div>
              <span v-if="selectedMember === member.name" class="member-check" aria-hidden="true">✓</span>
            </button>
          </div>
          <div v-else class="member-empty">未找到匹配「{{ query }}」的角色</div>
        </section>
      </div>

      <div v-else class="switcher-empty">
        <el-empty description="暂未安装任何资源包，请前往资源包工作台" :image-size="84">
          <p class="empty-hint">导入本地 .zip 资源包，或订阅远程资源包源后即可在此一键切换企划与角色。</p>
          <el-button type="primary" plain @click="$emit('open-packs')">打开资源包工作台</el-button>
        </el-empty>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  showBack: { type: Boolean, default: false },
  backIcon: { type: String, default: '' },
  backgroundStyle: { type: Object, default: () => ({}) },
  packs: { type: Array, default: () => [] },
  currentProject: { type: String, default: '' },
  currentPack: { type: Object, default: null },
  members: { type: Array, default: () => [] },
  selectedMember: { type: String, default: '' },
  assetUrl: { type: Function, required: true }
})

defineEmits(['close', 'back', 'select-pack', 'select-member', 'open-packs'])

const query = ref('')

watch(() => [props.visible, props.currentProject], () => {
  query.value = ''
})

const activeMember = computed(() =>
  props.members.find(m => m.name === props.selectedMember) || null
)

const filteredMembers = computed(() => {
  const kw = query.value.toLowerCase()
  if (!kw) return props.members
  return props.members.filter(m =>
    String(m.memberName || '').toLowerCase().includes(kw) ||
    String(m.name || '').toLowerCase().includes(kw)
  )
})

function memberCardStyle(member) {
  if (props.selectedMember !== member.name) return undefined
  const hex = member.color ? `#${member.color}` : '#aff3dd'
  return {
    borderColor: hex,
    boxShadow: `0 0 0 1px ${hex}66, 0 6px 20px ${hex}33`
  }
}
</script>

<style scoped>
.switcher-modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.48);
  backdrop-filter: blur(12px) saturate(1.4);
  -webkit-backdrop-filter: blur(12px) saturate(1.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  padding: 20px;
  box-sizing: border-box;
}

.switcher-content {
  width: min(860px, 92vw);
  max-height: 82vh;
  border-radius: 18px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  position: relative;
  color: #f8fafc;
}

.switcher-content::before {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(12, 18, 30, 0.62);
  backdrop-filter: blur(22px) saturate(1.5);
  -webkit-backdrop-filter: blur(22px) saturate(1.5);
  z-index: 1;
  pointer-events: none;
}

.switcher-header,
.switcher-body,
.switcher-empty {
  position: relative;
  z-index: 2;
}

.switcher-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.header-titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.header-titles h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
  letter-spacing: 0.2px;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
}

.header-sub {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: rgba(241, 245, 249, 0.78);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.icon-btn,
.close-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}

.icon-btn:hover,
.close-btn:hover {
  background: rgba(255, 255, 255, 0.2);
  transform: scale(1.06);
}

.close-btn {
  font-size: 20px;
  line-height: 1;
}

.back-icon {
  width: 18px;
  height: 18px;
  filter: brightness(0) invert(1);
}

.manage-btn {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.1);
  color: #f1f5f9;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.manage-btn:hover {
  background: rgba(255, 255, 255, 0.2);
  border-color: rgba(255, 255, 255, 0.4);
}

.switcher-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 18px 20px 20px;
  overflow: hidden;
}

.section-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.members-section {
  flex: 1;
  min-height: 0;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.section-label {
  font-size: 13px;
  font-weight: 600;
  color: rgba(248, 250, 252, 0.92);
}

.section-count,
.section-count-inline {
  font-size: 12px;
  font-weight: 400;
  color: rgba(226, 232, 240, 0.7);
}

.pack-strip {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding: 2px 2px 6px;
  scrollbar-width: thin;
}

.pack-card {
  flex: 0 0 auto;
  min-width: 172px;
  max-width: 240px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.08);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: transform 0.18s ease, background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.pack-card:hover {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.35);
  transform: translateY(-1px);
}

.pack-card.active {
  background: rgba(255, 255, 255, 0.2);
  border-color: rgba(175, 243, 221, 0.85);
  box-shadow: 0 0 0 1px rgba(175, 243, 221, 0.35), 0 6px 18px rgba(0, 0, 0, 0.24);
}

.pack-logo {
  width: 38px;
  height: 38px;
  object-fit: contain;
  flex: none;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.3));
}

.pack-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.pack-name {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pack-sub {
  font-size: 11px;
  color: rgba(226, 232, 240, 0.72);
}

.pack-check {
  color: #aff3dd;
  font-weight: 700;
  font-size: 14px;
  flex: none;
}

.member-search {
  width: 200px;
}

.search-input {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  font: inherit;
  font-size: 12px;
  outline: none;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.search-input::placeholder {
  color: rgba(226, 232, 240, 0.6);
}

.search-input:focus {
  border-color: rgba(175, 243, 221, 0.8);
  background: rgba(255, 255, 255, 0.16);
}

.member-grid {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(176px, 1fr));
  gap: 10px;
  padding: 2px 4px 4px 2px;
  align-content: start;
  scrollbar-width: thin;
}

.member-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 13px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: rgba(255, 255, 255, 0.07);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition: transform 0.16s ease, background 0.16s ease, border-color 0.16s ease;
}

.member-card:hover {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.34);
  transform: translateY(-1px);
}

.member-card.active {
  background: rgba(255, 255, 255, 0.18);
}

.member-avatar {
  flex: none;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.member-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.member-name {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.member-swatch {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: rgba(226, 232, 240, 0.72);
}

.color-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35);
}

.member-check {
  font-size: 14px;
  font-weight: 700;
  color: #aff3dd;
  flex: none;
}

.member-empty {
  padding: 36px 16px;
  text-align: center;
  color: rgba(226, 232, 240, 0.72);
  font-size: 13px;
}

.switcher-empty {
  padding: 40px 24px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.empty-hint {
  margin: 0 0 16px;
  font-size: 13px;
  color: rgba(226, 232, 240, 0.8);
}
</style>
