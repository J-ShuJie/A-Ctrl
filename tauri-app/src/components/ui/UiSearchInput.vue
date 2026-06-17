<script setup lang="ts">
/**
 * UiSearchInput — 统一搜索输入框
 * 设计规范 §5.8
 */
import { Search } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    placeholder?: string;
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    placeholder: "",
    disabled: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
  submit: [];
}>();

function onInput(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).value);
}

function onKeyEnter() {
  if (props.modelValue.trim()) {
    emit("submit");
  }
}
</script>

<template>
  <div class="relative">
    <Search
      class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--actrl-input-placeholder)]"
    />
    <input
      type="text"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      class="actrl-ui-input w-full pl-9 pr-3 py-2 text-sm focus:outline-none transition-all disabled:cursor-not-allowed"
      @input="onInput"
      @keydown.enter.prevent="onKeyEnter"
    />
  </div>
</template>
