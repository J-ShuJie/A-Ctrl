<script setup lang="ts">
/**
 * UiTabs — 统一标签页组件
 * 设计规范 §5.4
 */
export interface UiTab {
  value: string;
  label: string;
  disabled?: boolean;
}

defineProps<{
  modelValue: string;
  tabs: UiTab[];
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();
</script>

<template>
  <div class="flex items-center space-x-1 bg-[var(--actrl-tabs-bg)] p-1 rounded-[var(--actrl-radius-control)] select-none w-fit">
    <button
      v-for="tab in tabs"
      :key="tab.value"
      type="button"
      :disabled="tab.disabled"
      class="px-4 py-1.5 text-sm font-medium rounded-[var(--actrl-radius-control)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--actrl-state-focus-ring)]"
      :class="
        modelValue === tab.value
          ? 'bg-[var(--actrl-tabs-active-bg)] text-[var(--actrl-tabs-active-fg)] shadow-[var(--actrl-shadow-surface)]'
          : tab.disabled
            ? 'text-[var(--actrl-button-disabled-fg)] cursor-not-allowed'
            : 'text-[var(--actrl-tabs-fg)] hover:text-[var(--actrl-tabs-active-fg)] hover:bg-[var(--actrl-tabs-hover-bg)]'
      "
      @click="!tab.disabled && emit('update:modelValue', tab.value)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>
