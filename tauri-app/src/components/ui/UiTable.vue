<script setup lang="ts">
/**
 * UiTable — 统一表格容器组件
 * 设计规范 §5.3
 */
export interface UiTableColumn {
  key: string;
  label: string;
  align?: "left" | "center" | "right";
  width?: string;
}

defineProps<{
  columns: UiTableColumn[];
}>();
</script>

<template>
  <div class="w-full overflow-hidden rounded-[var(--actrl-radius-card)] border bg-[var(--actrl-table-bg)] shadow-[var(--actrl-shadow-surface)]" style="border-color: var(--actrl-color-border)">
    <table class="w-full text-left text-sm text-[var(--actrl-table-fg)]">
      <thead class="bg-[var(--actrl-table-head-bg)] border-b border-[var(--actrl-color-border)] text-xs font-medium text-[var(--actrl-table-head-fg)] uppercase tracking-wider select-none">
        <tr>
          <th
            v-for="column in columns"
            :key="column.key"
            class="px-4 py-3"
            :class="{
              'text-right': column.align === 'right',
              'text-center': column.align === 'center',
            }"
            :style="column.width ? { width: column.width } : undefined"
          >
            {{ column.label }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-[var(--actrl-color-border)]">
        <slot />
      </tbody>
    </table>
    <div v-if="$slots.empty" class="p-6">
      <slot name="empty" />
    </div>
  </div>
</template>
