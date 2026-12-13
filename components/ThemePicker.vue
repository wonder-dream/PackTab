<template>
  <div class="themes" role="group" aria-label="主题角色">
    <button v-for="member in members" :key="member.name" :title="member.memberName"
      :aria-pressed="selected === member.name" @click="$emit('select', member.name)">
      <el-avatar :size="28" :src="assetUrl(member.avatar)" :style="{ backgroundColor: '#' + member.color }">
        {{ member.memberName.slice(0, 1) }}
      </el-avatar>
      <span class="name">{{ member.memberName }}</span>
      <span v-if="selected === member.name" aria-hidden="true">✓</span>
    </button>
  </div>
</template>

<script setup>
defineProps({ members: Array, selected: String, assetUrl: Function })
defineEmits(['select'])
</script>

<style scoped>
.themes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--theme-width, 148px)), 1fr));
  gap: 8px;
  overflow-y: auto;
  max-height: 264px;
  padding: 3px;
  scrollbar-width: thin;
}
button {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
  font: inherit;
  color: inherit;
  cursor: pointer;
  border: 1px solid #ffffff26;
  background: #ffffff0d;
  border-radius: 12px;
  padding: 8px;
}
button:hover { background: #ffffff1f; }
button[aria-pressed=true] { border-color: #aff3dd; background: #87efcc26; }
.name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.el-avatar { flex: none; text-shadow: 0 1px 3px #0009; }
</style>
