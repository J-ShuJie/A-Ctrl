<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import EntityIconPicker from "./EntityIconPicker.vue";
import { useAppI18n } from "../lib/appLanguage";
import {
  clearBackdropPointerStart,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  requestEscapeQuickClose,
  useDialogQuickCloseRequester,
} from "../lib/dialogQuickClose";
import {
  DEFAULT_ENTITY_ICONS,
  normalizeEntityIconName,
  type EntityIconKind,
} from "../lib/entityIcons";
import { normalizeEntityIconColor, type EntityIconColor } from "../lib/entityColors";

const props = defineProps<{
  open: boolean;
  kind: Exclude<EntityIconKind, "project">;
  mode?: "create" | "rename";
  initialName: string;
  initialIcon?: string | null;
  initialIconColor?: EntityIconColor;
  favoriteIcons?: string[];
  favoriteColors?: string[];
}>();

const emit = defineEmits<{
  close: [];
  submit: [payload: { name: string; icon: string; iconColor: EntityIconColor }];
  openIconSettings: [];
}>();

const requestQuickClose = useDialogQuickCloseRequester();
const { t } = useAppI18n();

const name = ref("");
const icon = ref("");
const iconColor = ref<EntityIconColor>({ mode: "auto" });

const dialogTitle = computed(() => {
  if (props.mode === "rename") {
    return props.kind === "folder" ? t("重命名文件夹") : t("重命名集合");
  }

  return props.kind === "folder" ? t("新建文件夹") : t("新建集合");
});
const nameLabel = computed(() => (props.kind === "folder" ? t("文件夹名称") : t("集合名称")));
const submitLabel = computed(() => (props.mode === "rename" ? t("保存") : t("创建")));

watch(
  () => props.open,
  (open) => {
    if (!open) {
      return;
    }

    name.value = props.initialName;
    icon.value = normalizeEntityIconName(props.initialIcon, props.kind);
    iconColor.value = normalizeEntityIconColor(props.initialIconColor);
  },
  { immediate: true },
);

function close() {
  emit("close");
}

function submit() {
  emit("submit", {
    name: name.value.trim() || props.initialName,
    icon: normalizeEntityIconName(icon.value || DEFAULT_ENTITY_ICONS[props.kind], props.kind),
    iconColor: normalizeEntityIconColor(iconColor.value),
  });
}

function onWindowKeydown(event: KeyboardEvent) {
  if (!props.open) {
    return;
  }

  requestEscapeQuickClose(event, requestQuickClose, close);
}

if (typeof window !== "undefined") {
  window.addEventListener("keydown", onWindowKeydown);
}

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", onWindowKeydown);
  }
});
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
    @pointerdown="markBackdropPointerStart"
    @pointerup="requestBackdropQuickClose($event, requestQuickClose, close)"
    @pointercancel="clearBackdropPointerStart"
  >
    <div class="w-full max-w-[420px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
      <p class="text-lg font-semibold text-[var(--ink)]">{{ dialogTitle }}</p>
      <div class="mt-5 flex items-end gap-3">
        <EntityIconPicker
          v-model="icon"
          v-model:color-value="iconColor"
          :kind="kind"
          :favorite-icons="favoriteIcons"
          :favorite-colors="favoriteColors"
          :color-seed="`${kind}:${initialName}`"
          @open-icon-settings="emit('openIconSettings')"
        />
        <label class="min-w-0 flex-1">
          <span class="text-sm font-semibold text-[var(--ink)]">{{ nameLabel }}</span>
          <input
            v-model="name"
            class="mt-2 w-full border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[rgba(28,22,14,0.32)]"
            type="text"
            @keydown.enter.prevent="submit"
            @keydown.esc.stop.prevent="requestQuickClose(close)"
          />
        </label>
      </div>
      <div class="mt-5 flex justify-end gap-2">
        <button class="px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="close">{{ t("取消") }}</button>
        <button class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white" type="button" @click="submit">{{ submitLabel }}</button>
      </div>
    </div>
  </div>
</template>
