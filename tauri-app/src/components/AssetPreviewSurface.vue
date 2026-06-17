<script setup lang="ts">
import { computed, ref } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import {
  clearBackdropPointerStart,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  requestEscapeQuickClose,
  useDialogQuickCloseRequester,
} from "../lib/dialogQuickClose";

const props = withDefaults(
  defineProps<{
    kind: "video" | "image" | "json";
    src?: string;
    alt?: string;
    emptyLabel?: string;
    showZoomButton?: boolean;
  }>(),
  {
    src: "",
    alt: "",
    emptyLabel: "",
    showZoomButton: true,
  },
);

const isPreviewOpen = ref(false);
const requestQuickClose = useDialogQuickCloseRequester();
const { t } = useAppI18n();

const normalizedSrc = computed(() => props.src.trim());
const isImage = computed(() => props.kind === "image" && !!normalizedSrc.value);
const isVideo = computed(() => props.kind === "video" && !!normalizedSrc.value);
const isPreviewable = computed(() => isImage.value || isVideo.value);

function openPreview() {
  if (!isPreviewable.value) {
    return;
  }

  isPreviewOpen.value = true;
}

function closePreview() {
  isPreviewOpen.value = false;
}
</script>

<template>
  <div class="relative overflow-hidden border border-[var(--line)] bg-[rgba(249,245,239,0.86)]">
    <button
      v-if="isPreviewable && showZoomButton"
      type="button"
      class="absolute right-3 top-3 z-10 border border-[var(--line)] bg-white/86 px-2 py-1 text-xs text-[var(--ink)] transition hover:bg-white"
      @click.stop="openPreview"
    >
      {{ t("放大") }}
    </button>

    <button
      v-if="isImage"
      type="button"
      class="flex w-full items-center justify-center bg-[rgba(249,245,239,0.86)] px-3 py-3"
      @click="openPreview"
    >
      <img :src="normalizedSrc" :alt="alt" class="max-h-[min(48vh,420px)] w-full object-contain" />
    </button>

    <div v-else-if="isVideo" class="bg-[rgba(12,14,17,0.96)] px-3 py-3">
      <video :src="normalizedSrc" class="max-h-[min(48vh,420px)] w-full object-contain" controls preload="metadata"></video>
    </div>

    <div v-else class="flex min-h-[12rem] items-center justify-center px-3 py-3 text-sm text-[var(--muted)]">
      {{ emptyLabel || t("无文件") }}
    </div>
  </div>

  <Teleport to="body">
    <div
      v-if="isPreviewOpen"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.82)] px-4 py-4 backdrop-blur-[2px]"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, closePreview)"
      @pointercancel="clearBackdropPointerStart"
      @keydown.esc.window="requestEscapeQuickClose($event, requestQuickClose, closePreview, isPreviewOpen)"
    >
      <div
        class="flex max-h-full w-full max-w-[min(1280px,96vw)] flex-col overflow-hidden border border-[var(--line)] bg-[var(--surface)] shadow-[0_18px_48px_rgba(18,16,13,0.26)]"
      >
        <div class="flex items-center justify-end border-b border-[var(--line)] px-4 py-3">
          <button
            type="button"
            class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
            @click="closePreview"
          >
            {{ t("关闭") }}
          </button>
        </div>

        <div class="min-h-0 flex-1 overflow-auto px-4 py-4">
          <img
            v-if="isImage"
            :src="normalizedSrc"
            :alt="alt"
            class="mx-auto block max-h-[calc(100vh-8rem)] max-w-full object-contain"
          />
          <video
            v-else-if="isVideo"
            :src="normalizedSrc"
            class="mx-auto block max-h-[calc(100vh-8rem)] max-w-full bg-black object-contain"
            controls
            preload="metadata"
          ></video>
        </div>
      </div>
    </div>
  </Teleport>
</template>
