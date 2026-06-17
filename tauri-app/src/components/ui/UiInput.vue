<script setup lang="ts">
/**
 * UiInput — 统一输入框组件
 * 设计规范 §5.2
 */
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    placeholder?: string;
    error?: string;
    disabled?: boolean;
    type?: string;
  }>(),
  {
    modelValue: "",
    placeholder: "",
    error: "",
    disabled: false,
    type: "text",
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const inputClass = computed(() => {
  const base =
    "actrl-ui-input w-full px-3 py-2 text-sm focus:outline-none transition-all";
  const stateClass = props.error
    ? "actrl-ui-input-error"
    : "";
  const disabledClass = props.disabled
    ? "cursor-not-allowed"
    : "";
  return [base, stateClass, disabledClass];
});

function onInput(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).value);
}
</script>

<template>
  <div class="space-y-1.5">
    <label v-if="$slots.label" class="block text-sm font-medium text-[var(--actrl-color-text-muted)] select-none">
      <slot name="label" />
    </label>
    <input
      :type="type"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :class="inputClass"
      @input="onInput"
    />
    <p v-if="error" class="text-xs text-[var(--actrl-input-error)] font-medium">{{ error }}</p>
  </div>
</template>
