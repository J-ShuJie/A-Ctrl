<script setup lang="ts">
/**
 * UiToast — 全局 Toast 通知渲染器
 * 设计规范 §5.11
 * 在 App.vue 中全局挂载一次即可
 */
import { useToast, type ToastVariant } from "../../lib/useToast";
import { CircleAlert, CircleCheck, Info, X } from "lucide-vue-next";

const { toasts, removeToast } = useToast();

const variantIcons = {
  success: {
    component: CircleCheck,
    class: "text-[var(--actrl-color-success)]",
  },
  error: {
    component: CircleAlert,
    class: "text-[var(--actrl-color-danger)]",
  },
  warning: {
    component: CircleAlert,
    class: "text-[var(--actrl-color-warning)]",
  },
  info: {
    component: Info,
    class: "text-[var(--actrl-color-info)]",
  },
} satisfies Record<ToastVariant, { component: typeof CircleCheck; class: string }>;
</script>

<template>
  <Teleport to="body">
    <div
      v-if="toasts.length"
      class="fixed bottom-4 right-4 z-60 flex flex-col gap-2 pointer-events-none"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="pointer-events-auto flex items-start gap-3 rounded-[var(--actrl-radius-control)] border px-4 py-3 max-w-[380px] animate-[ui-toast-in_0.2s_ease-out]"
        style="border: var(--actrl-toast-border); background: var(--actrl-toast-bg); color: var(--actrl-toast-fg); box-shadow: var(--actrl-toast-shadow)"
      >
        <component
          :is="variantIcons[toast.variant].component"
          :class="['size-5 shrink-0 mt-0.5', variantIcons[toast.variant].class]"
          :stroke-width="1.5"
        />
        <div class="min-w-0 flex-1">
          <p class="text-sm font-medium text-[var(--actrl-toast-fg)]">{{ toast.title }}</p>
          <p v-if="toast.description" class="text-sm text-[var(--actrl-color-text-muted)] mt-0.5">
            {{ toast.description }}
          </p>
        </div>
        <button
          class="shrink-0 text-[var(--actrl-color-text-subtle)] hover:text-[var(--actrl-color-text)] transition"
          type="button"
          @click="removeToast(toast.id)"
        >
          <X class="size-4" />
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style>
@keyframes ui-toast-in {
  from {
    transform: translateY(8px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}
</style>
