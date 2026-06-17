<script setup lang="ts">
/**
 * UiSkeleton — 统一骨架屏占位组件
 * 设计规范 §6.2
 */
withDefaults(
  defineProps<{
    variant?: "text" | "block" | "circle";
    width?: string;
    height?: string;
  }>(),
  {
    variant: "text",
    width: "",
    height: "",
  },
);
</script>

<template>
  <div
    class="animate-pulse rounded-md"
    :class="{
      'h-4 bg-[var(--actrl-skeleton-bg)]': variant === 'text',
      'h-10 bg-[var(--actrl-skeleton-bg)] border border-[var(--actrl-color-border)]': variant === 'block',
      'rounded-full bg-[var(--actrl-skeleton-bg)] aspect-square': variant === 'circle',
    }"
    :style="{
      width: width || (variant === 'circle' ? '40px' : '100%'),
      height: height || undefined,
    }"
  />
</template>
