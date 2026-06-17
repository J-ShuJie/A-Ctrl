<script setup lang="ts">
/**
 * UiEmptyState — 统一空状态组件
 * 设计规范 §6.4
 */
import { Mail } from "lucide-vue-next";

defineProps<{
  icon?: string;
  title: string;
  actionLabel?: string;
}>();

const emit = defineEmits<{
  action: [];
}>();
</script>

<template>
  <div class="flex flex-col items-center justify-center py-12 text-center select-none">
    <div class="size-12 rounded-full bg-[var(--actrl-color-surface-muted)] flex items-center justify-center mb-4">
      <slot name="icon">
        <Mail
          class="size-6 text-[var(--actrl-color-text-subtle)]"
          stroke-width="1.5"
        />
      </slot>
    </div>
    <h3 class="text-sm font-medium text-[var(--actrl-color-text)]">{{ title }}</h3>
    <slot name="description" />
    <button
      v-if="actionLabel"
      class="mt-4 px-4 py-2 text-sm font-medium text-[var(--actrl-color-accent)] bg-[var(--actrl-color-accent-soft)] hover:bg-[var(--actrl-state-hover-bg)] rounded-[var(--actrl-radius-control)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--actrl-state-focus-ring)]"
      type="button"
      @click="emit('action')"
    >
      {{ actionLabel }}
    </button>
  </div>
</template>
