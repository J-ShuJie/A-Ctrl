<script setup lang="ts">
/**
 * UiCheckbox — 统一复选框组件
 * 设计规范 §5.2
 */
withDefaults(
  defineProps<{
    modelValue?: boolean;
    label?: string;
    disabled?: boolean;
  }>(),
  {
    modelValue: false,
    label: "",
    disabled: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
}>();

function onChange(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).checked);
}
</script>

<template>
  <label
    class="inline-flex items-center gap-2.5 select-none group"
    :class="disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'"
  >
    <input
      type="checkbox"
      :checked="modelValue"
      :disabled="disabled"
      class="h-4 w-4 rounded border-[var(--actrl-color-border)] text-[var(--actrl-color-accent)] focus:ring-[var(--actrl-state-focus-ring)] focus:ring-offset-0 disabled:opacity-50 disabled:cursor-not-allowed"
      @change="onChange"
    />
    <span
      v-if="label || $slots.default"
      class="text-sm text-[var(--actrl-color-text-muted)] group-hover:text-[var(--actrl-color-text)]"
    >
      <slot>{{ label }}</slot>
    </span>
  </label>
</template>
