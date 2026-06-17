<script setup lang="ts">
/**
 * UiTextarea — 统一多行输入组件
 * 设计规范 §5.2
 */
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    placeholder?: string;
    error?: string;
    disabled?: boolean;
    rows?: number;
  }>(),
  {
    modelValue: "",
    placeholder: "",
    error: "",
    disabled: false,
    rows: 3,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const textareaClass = computed(() => {
  const base =
    "actrl-ui-input w-full px-3 py-2 text-sm focus:outline-none transition-all resize-y min-h-[80px]";
  const stateClass = props.error
    ? "actrl-ui-input-error"
    : "";
  const disabledClass = props.disabled
    ? "cursor-not-allowed"
    : "";
  return [base, stateClass, disabledClass];
});

function onInput(event: Event) {
  emit("update:modelValue", (event.target as HTMLTextAreaElement).value);
}
</script>

<template>
  <div class="space-y-1.5">
    <label v-if="$slots.label" class="block text-sm font-medium text-[var(--actrl-color-text-muted)] select-none">
      <slot name="label" />
    </label>
    <textarea
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :rows="rows"
      :class="textareaClass"
      @input="onInput"
    />
    <p v-if="error" class="text-xs text-[var(--actrl-input-error)] font-medium">{{ error }}</p>
  </div>
</template>
