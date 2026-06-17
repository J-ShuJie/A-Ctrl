<script setup lang="ts">
/**
 * UiButton — 统一按钮组件
 * 设计规范 §5.1
 */
import { computed } from "vue";
import { LoaderCircle } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "ghost" | "destructive";
    size?: "sm" | "md";
    loading?: boolean;
    disabled?: boolean;
    type?: "button" | "submit" | "reset";
  }>(),
  {
    variant: "primary",
    size: "md",
    loading: false,
    disabled: false,
    type: "button",
  },
);

const baseClass =
  "actrl-ui-button inline-flex items-center justify-center font-medium select-none transition-colors focus-visible:outline-none";

const sizeClass = computed(() =>
  props.size === "sm"
    ? "px-3 py-1.5 text-xs rounded-md gap-1.5"
    : "px-4 py-2 text-sm rounded-md gap-2",
);

const variantClass = computed(() => {
  if (props.disabled && !props.loading) {
    return "actrl-ui-button-disabled cursor-not-allowed";
  }

  switch (props.variant) {
    case "secondary":
      return "actrl-ui-button-secondary";
    case "ghost":
      return "actrl-ui-button-ghost";
    case "destructive":
      return "actrl-ui-button-destructive";
    default:
      return "actrl-ui-button-primary";
  }
});

const loadingClass = computed(() =>
  props.loading ? "opacity-80 pointer-events-none cursor-wait" : "",
);
</script>

<template>
  <button
    :type="type"
    :disabled="disabled"
    :aria-disabled="loading || undefined"
    :class="[baseClass, sizeClass, variantClass, loadingClass]"
  >
    <LoaderCircle
      v-if="loading"
      class="size-4 animate-spin"
    />
    <slot />
  </button>
</template>
