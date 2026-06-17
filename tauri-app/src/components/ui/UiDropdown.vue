<script setup lang="ts">
/**
 * UiDropdown — 统一下拉菜单组件
 * 设计规范 §5.7
 * 使用 @floating-ui/vue 进行锚点定位
 * 键盘支持: Esc 关闭, ↑↓ 导航, Enter/Space 选择
 */
import { ref, computed, onBeforeUnmount, onMounted, nextTick } from "vue";
import { useFloating, offset, flip, shift, autoUpdate, type Placement } from "@floating-ui/vue";

export interface UiDropdownItem {
  key: string;
  label: string;
  icon?: string;
  variant?: "default" | "destructive";
  disabled?: boolean;
  separator?: boolean;
}

const props = withDefaults(
  defineProps<{
    items: UiDropdownItem[];
    placement?: Placement;
  }>(),
  {
    placement: "bottom-start",
  },
);

const emit = defineEmits<{
  select: [key: string];
}>();

const isOpen = ref(false);
const focusedIndex = ref(-1);
const referenceEl = ref<HTMLElement | null>(null);
const floatingEl = ref<HTMLElement | null>(null);
const triggerEl = ref<HTMLElement | null>(null);

const { floatingStyles } = useFloating(referenceEl, floatingEl, {
  placement: computed(() => props.placement),
  middleware: [offset(4), flip(), shift({ padding: 8 })],
  whileElementsMounted: autoUpdate,
});

const actionableItems = computed(() =>
  props.items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !item.separator && !item.disabled),
);

async function open() {
  isOpen.value = true;
  focusedIndex.value = -1;
  await nextTick();
}

function close() {
  isOpen.value = false;
  focusedIndex.value = -1;
  triggerEl.value?.focus();
}

function toggle() {
  if (isOpen.value) {
    close();
  } else {
    open();
  }
}

function selectItem(item: UiDropdownItem) {
  if (item.disabled || item.separator) {
    return;
  }
  emit("select", item.key);
  close();
}

function onKeyDown(event: KeyboardEvent) {
  if (!isOpen.value) {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
    return;
  }

  switch (event.key) {
    case "Escape":
      event.preventDefault();
      event.stopPropagation();
      close();
      break;
    case "ArrowDown":
      event.preventDefault();
      moveFocus(1);
      break;
    case "ArrowUp":
      event.preventDefault();
      moveFocus(-1);
      break;
    case "Enter":
    case " ":
      event.preventDefault();
      if (focusedIndex.value >= 0) {
        const item = props.items[focusedIndex.value];
        if (item && !item.disabled && !item.separator) {
          selectItem(item);
        }
      }
      break;
  }
}

function moveFocus(direction: number) {
  if (actionableItems.value.length === 0) return;

  const currentActionIndex = actionableItems.value.findIndex(
    ({ index }) => index === focusedIndex.value,
  );

  let nextActionIndex: number;
  if (currentActionIndex === -1) {
    nextActionIndex = direction === 1 ? 0 : actionableItems.value.length - 1;
  } else {
    nextActionIndex =
      (currentActionIndex + direction + actionableItems.value.length) %
      actionableItems.value.length;
  }

  focusedIndex.value = actionableItems.value[nextActionIndex].index;
}

function onWindowPointerDown(event: PointerEvent) {
  if (!isOpen.value) {
    return;
  }

  const target = event.target;
  if (
    target instanceof Node &&
    (referenceEl.value?.contains(target) || floatingEl.value?.contains(target))
  ) {
    return;
  }

  close();
}

onMounted(() => {
  window.addEventListener("pointerdown", onWindowPointerDown);
});

onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", onWindowPointerDown);
});
</script>

<template>
  <div ref="referenceEl" class="relative inline-flex">
    <div
      ref="triggerEl"
      tabindex="0"
      role="button"
      :aria-expanded="isOpen"
      aria-haspopup="menu"
      @click="toggle"
      @keydown="onKeyDown"
    >
      <slot name="trigger" :is-open="isOpen" />
    </div>
  </div>
  <Teleport to="body">
    <div
      v-if="isOpen"
      ref="floatingEl"
      :style="floatingStyles"
      class="actrl-ui-popover z-30 inline-flex min-w-[160px] flex-col overflow-hidden py-1"
      role="menu"
      @keydown="onKeyDown"
    >
      <template v-for="(item, index) in items" :key="item.key">
        <div v-if="item.separator" class="my-1 h-px bg-[var(--actrl-color-border)]" />
        <button
          v-else
          class="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition outline-none"
          :class="[
            item.disabled
              ? 'text-[var(--actrl-button-disabled-fg)] cursor-not-allowed'
              : item.variant === 'destructive'
                ? 'text-[var(--actrl-color-danger)] hover:bg-[var(--actrl-color-danger-soft)]'
                : 'text-[var(--actrl-color-text)] hover:bg-[var(--actrl-state-hover-bg)]',
            focusedIndex === index && !item.disabled ? 'bg-[var(--actrl-state-hover-bg)]' : '',
          ]"
          :disabled="item.disabled"
          type="button"
          role="menuitem"
          :tabindex="-1"
          @click="selectItem(item)"
          @pointerenter="focusedIndex = index"
        >
          {{ item.label }}
        </button>
      </template>
    </div>
  </Teleport>
</template>
