<script setup lang="ts">
/**
 * UiProgress — 统一进度条组件
 * 设计规范 §5.10
 * 硬约束：必须反映真实进度，禁止虚假进度动画
 */
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    value?: number;
    indeterminate?: boolean;
    size?: "sm" | "md";
    variant?: "default" | "success" | "error";
  }>(),
  {
    value: 0,
    indeterminate: false,
    size: "sm",
    variant: "default",
  },
);

const clampedValue = computed(() => Math.max(0, Math.min(100, props.value)));

const heightClass = computed(() =>
  props.size === "md" ? "h-2" : "h-1.5",
);

const barColorClass = computed(() => {
  const map: Record<string, string> = {
    default: "actrl-ui-progress-bar",
    success: "actrl-ui-progress-bar actrl-ui-progress-bar-success",
    error: "actrl-ui-progress-bar actrl-ui-progress-bar-error",
  };
  return map[props.variant] ?? map.default;
});
</script>

<template>
  <div
    :class="[heightClass, 'actrl-ui-progress-track w-full overflow-hidden']"
    role="progressbar"
    :aria-valuenow="indeterminate ? undefined : clampedValue"
    :aria-valuemin="0"
    :aria-valuemax="100"
  >
    <div
      v-if="indeterminate"
      :class="[heightClass, barColorClass, 'w-1/3 animate-[ui-indeterminate_1.5s_ease-in-out_infinite]']"
    />
    <div
      v-else
      :class="[heightClass, barColorClass, 'transition-all duration-300']"
      :style="{ width: `${clampedValue}%` }"
    />
  </div>
</template>

<style>
@keyframes ui-indeterminate {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(400%); }
}
</style>
