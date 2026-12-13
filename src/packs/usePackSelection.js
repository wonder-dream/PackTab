import { onBeforeUnmount, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { APP_CONFIG } from '../utils/appConfig.js'
import { getDefaultMemberByProject, normalizeProject, notifyNewTab, storage } from '../utils/util.js'
import { usePackView } from './usePackView.js'

const { CURRENT_PROJECT, DEFAULT_MEMBER } = APP_CONFIG.STORAGE_KEYS

// 设置页与弹窗共用选择逻辑；清单重载、订阅与 URL 生命周期仍由 usePackView 管理。
export function usePackSelection() {
  const view = usePackView()
  const { currentProject, selectedMember, allPacks, members } = view

  function syncSelection() {
    currentProject.value = normalizeProject(storage.getString(CURRENT_PROJECT))
    const saved = storage.getString(DEFAULT_MEMBER)
    selectedMember.value = members.value.some(m => m.name === saved)
      ? saved : getDefaultMemberByProject(currentProject.value)
  }

  function selectPack(id) {
    if (!allPacks.value.some(pack => pack.id === id)) return
    const memberName = getDefaultMemberByProject(id)
    const previous = storage.getString(CURRENT_PROJECT)
    try {
      storage.set(CURRENT_PROJECT, id)
      try {
        storage.set(DEFAULT_MEMBER, memberName)
      } catch (error) {
        storage.set(CURRENT_PROJECT, previous)
        throw error
      }
      syncSelection()
      notifyNewTab('PROJECT_CHANGE', { currentProject: id, memberName })
    } catch {
      ElMessage.error('无法保存资源包选择，请检查本地存储空间')
    }
  }

  function selectTheme(memberName) {
    const project = currentProject.value
    syncSelection()
    if (project !== currentProject.value || !members.value.some(m => m.name === memberName)) return
    try {
      storage.set(DEFAULT_MEMBER, memberName)
      selectedMember.value = memberName
      notifyNewTab('THEME_CHANGE', { currentProject: project, memberName })
    } catch {
      ElMessage.error('无法保存主题，请检查本地存储空间')
    }
  }

  function onStorage({ key }) {
    if (!key || key === CURRENT_PROJECT || key === DEFAULT_MEMBER) syncSelection()
  }
  function onChromeChange(changes, area) {
    // 两个通道可能乱序，以最新的本地选择为准，不回写。
    if (area === 'local' && (changes.project_change || changes.theme_change)) syncSelection()
  }
  const events = globalThis.chrome?.storage?.onChanged
  onMounted(() => {
    window.addEventListener('storage', onStorage)
    events?.addListener(onChromeChange)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('storage', onStorage)
    events?.removeListener(onChromeChange)
  })
  return { ...view, syncSelection, selectPack, selectTheme }
}
