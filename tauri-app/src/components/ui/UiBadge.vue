<script setup lang="ts">
/**
 * UiBadge — 统一状态标签组件
 * 设计规范 §5.5
 */
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    variant?: "default" | "success" | "warning" | "error" | "accent";
    size?: "sm" | "md";
  }>(),
  {
    variant: "default",
    size: "sm",
  },
);

const badgeClass = computed(() => {
  const base = "inline-flex items-center font-medium rounded-[var(--actrl-radius-control)] border";
  const sizeClass =
    props.size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-xs";

  const variantMap: Record<string, string> = {
    default: "bg-[var(--actrl-badge-bg)] text-[var(--actrl-badge-fg)] border-[var(--actrl-color-border)]",
    success: "bg-[var(--actrl-color-success-soft)] text-[var(--actrl-color-success)] border-[var(--actrl-color-success-soft)]",
    warning: "bg-[var(--actrl-color-warning-soft)] text-[var(--actrl-color-warning)] border-[var(--actrl-color-warning-soft)]",
    error: "bg-[var(--actrl-color-danger-soft)] text-[var(--actrl-color-danger)] border-[var(--actrl-color-danger-soft)]",
    accent: "bg-[var(--actrl-color-accent-soft)] text-[var(--actrl-color-accent)] border-[var(--actrl-color-accent-soft)]",
  };

  return [base, sizeClass, variantMap[props.variant] ?? variantMap.default];
});
</script>

<template>
  <span :class="badgeClass">
    <slot />
  </span>
</template>
