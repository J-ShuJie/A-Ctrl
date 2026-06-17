<script setup lang="ts">
/**
 * UiSelect — 统一下拉选择组件
 * 设计规范 §5.2
 */
import { computed } from "vue";
import { ChevronDown } from "lucide-vue-next";

export interface UiSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    options: UiSelectOption[];
    placeholder?: string;
    error?: string;
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    placeholder: "",
    error: "",
    disabled: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const selectClass = computed(() => {
  const base =
    "actrl-ui-input w-full px-3 py-2 text-sm focus:outline-none transition-all appearance-none";
  const stateClass = props.error
    ? "actrl-ui-input-error"
    : "";
  const disabledClass = props.disabled
    ? "cursor-not-allowed"
    : "";
  return [base, stateClass, disabledClass];
});

function onChange(event: Event) {
  emit("update:modelValue", (event.target as HTMLSelectElement).value);
}
</script>

<template>
  <div class="space-y-1.5">
    <label v-if="$slots.label" class="block text-sm font-medium text-[var(--actrl-color-text-muted)] select-none">
      <slot name="label" />
    </label>
    <div class="relative">
      <select
        :value="modelValue"
        :disabled="disabled"
        :class="selectClass"
        @change="onChange"
      >
        <option v-if="placeholder" value="" disabled>{{ placeholder }}</option>
        <option
          v-for="option in options"
          :key="option.value"
          :value="option.value"
          :disabled="option.disabled"
        >
          {{ option.label }}
        </option>
      </select>
      <ChevronDown
        class="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--actrl-input-placeholder)]"
      />
    </div>
    <p v-if="error" class="text-xs text-[var(--actrl-input-error)] font-medium">{{ error }}</p>
  </div>
</template>
