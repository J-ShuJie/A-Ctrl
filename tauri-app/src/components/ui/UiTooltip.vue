<script setup lang="ts">
/**
 * UiTooltip — 统一 Tooltip 组件
 * 设计规范 §5.9
 * 使用 @floating-ui/vue 进行定位
 */
import { ref, computed } from "vue";
import { useFloating, offset, flip, shift, autoUpdate, type Placement } from "@floating-ui/vue";

const props = withDefaults(
  defineProps<{
    content: string;
    placement?: Placement;
    delay?: number;
  }>(),
  {
    placement: "top",
    delay: 400,
  },
);

const isVisible = ref(false);
const referenceEl = ref<HTMLElement | null>(null);
const floatingEl = ref<HTMLElement | null>(null);
let showTimer: ReturnType<typeof setTimeout> | null = null;

const { floatingStyles } = useFloating(referenceEl, floatingEl, {
  placement: computed(() => props.placement),
  middleware: [offset(6), flip(), shift({ padding: 8 })],
  whileElementsMounted: autoUpdate,
});

function onPointerEnter() {
  showTimer = setTimeout(() => {
    isVisible.value = true;
  }, props.delay);
}

function onPointerLeave() {
  if (showTimer) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  isVisible.value = false;
}
</script>

<template>
  <div
    ref="referenceEl"
    class="inline-flex"
    @pointerenter="onPointerEnter"
    @pointerleave="onPointerLeave"
    @focusin="onPointerEnter"
    @focusout="onPointerLeave"
  >
    <slot />
  </div>
  <Teleport to="body">
    <div
      v-if="isVisible && content"
      ref="floatingEl"
      :style="floatingStyles"
      class="z-30 px-2.5 py-1.5 text-xs font-medium text-[var(--actrl-tooltip-fg)] bg-[var(--actrl-tooltip-bg)] rounded-[var(--actrl-radius-control)] shadow-[var(--actrl-tooltip-shadow)] max-w-[240px] pointer-events-none select-none"
      role="tooltip"
    >
      {{ content }}
    </div>
  </Teleport>
</template>
