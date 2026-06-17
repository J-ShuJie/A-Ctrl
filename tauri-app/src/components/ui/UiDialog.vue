<script setup lang="ts">
/**
 * UiDialog — 统一弹窗容器组件
 * 设计规范 §5.6 + §9
 * 内置 pointerdown+pointerup 双判断关闭策略（AGENTS.md 硬约束）
 * Accessibility: role="dialog", aria-modal, aria-labelledby, Esc 关闭, focus trap
 */
import { inject, ref, watch, nextTick } from "vue";
import { X } from "lucide-vue-next";
import { dialogQuickCloseRequesterKey } from "../../lib/dialogQuickClose";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    size?: "sm" | "md" | "lg";
    /** 是否允许外部点击快捷关闭（受全局 dialogQuickCloseEnabled 控制） */
    allowQuickClose?: boolean;
  }>(),
  {
    title: "",
    size: "md",
    allowQuickClose: true,
  },
);

const emit = defineEmits<{
  close: [];
}>();

const requestQuickClose = inject(dialogQuickCloseRequesterKey, null);
const backdropPointerStartTarget = ref<EventTarget | null>(null);
const dialogRef = ref<HTMLElement | null>(null);
const titleId = `ui-dialog-title-${Math.random().toString(36).slice(2, 9)}`;
let previousActiveElement: HTMLElement | null = null;

const sizeClass: Record<string, string> = {
  sm: "max-w-[480px]",
  md: "max-w-[640px]",
  lg: "max-w-[960px]",
};

function onBackdropPointerDown(event: PointerEvent) {
  backdropPointerStartTarget.value = event.target;
}

function onBackdropPointerUp(event: PointerEvent) {
  if (!props.allowQuickClose) {
    backdropPointerStartTarget.value = null;
    return;
  }

  const startTarget = backdropPointerStartTarget.value;
  backdropPointerStartTarget.value = null;

  if (!startTarget || startTarget !== event.currentTarget) {
    return;
  }

  if (event.target !== event.currentTarget) {
    return;
  }

  if (requestQuickClose) {
    requestQuickClose(() => emit("close"));
  } else {
    emit("close");
  }
}

function onBackdropPointerCancel() {
  backdropPointerStartTarget.value = null;
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.stopPropagation();
    if (props.allowQuickClose) {
      if (requestQuickClose) {
        requestQuickClose(() => emit("close"));
      } else {
        emit("close");
      }
    }
    return;
  }

  // Focus trap: Tab / Shift+Tab
  if (event.key === "Tab" && dialogRef.value) {
    const focusableEls = dialogRef.value.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (focusableEls.length === 0) return;
    const first = focusableEls[0];
    const last = focusableEls[focusableEls.length - 1];

    if (event.shiftKey) {
      if (document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      previousActiveElement = document.activeElement as HTMLElement | null;
      await nextTick();
      dialogRef.value?.focus();
    } else {
      backdropPointerStartTarget.value = null;
      previousActiveElement?.focus();
      previousActiveElement = null;
    }
  },
);
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--actrl-color-overlay)] backdrop-blur-[2px] px-4"
      @pointerdown="onBackdropPointerDown"
      @pointerup="onBackdropPointerUp"
      @pointercancel="onBackdropPointerCancel"
      @keydown="onKeyDown"
    >
      <section
        ref="dialogRef"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        tabindex="-1"
        :class="['actrl-ui-surface flex w-full flex-col outline-none', sizeClass[size] ?? sizeClass.md]"
        :style="{ maxHeight: 'min(85vh, calc(100vh - 48px))' }"
        @pointerdown.stop
        @pointerup.stop
      >
        <!-- Header -->
        <header v-if="title || $slots.header" class="flex h-14 shrink-0 items-center justify-between border-b border-[var(--actrl-color-border)] px-5">
          <slot name="header">
            <h2 :id="titleId" class="text-lg font-semibold text-[var(--actrl-color-text)]">{{ title }}</h2>
          </slot>
          <button
            class="grid h-8 w-8 place-items-center rounded-md text-[var(--actrl-icon-button-fg)] transition hover:bg-[var(--actrl-state-hover-bg)] hover:text-[var(--actrl-color-text)]"
            type="button"
            @click="emit('close')"
          >
            <X class="size-4" />
          </button>
        </header>

        <!-- Body -->
        <div class="flex-1 overflow-y-auto p-5 custom-scrollbar">
          <slot />
        </div>

        <!-- Footer -->
        <footer v-if="$slots.footer" class="flex items-center justify-end gap-3 border-t border-[var(--actrl-color-border)] px-5 py-4">
          <slot name="footer" />
        </footer>
      </section>
    </div>
  </Teleport>
</template>
