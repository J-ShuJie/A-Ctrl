<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import {
  buildEmbeddedAssetPreviewUrl,
  buildLocalAssetPreviewUrl,
  buildRecordAssetPreviewUrl,
  isRemoteUrl,
} from "../lib/assetImport";
import type { AssetReuseGroup, AssetReuseLocation } from "../lib/assetReuse";

const props = defineProps<{
  groups: AssetReuseGroup[];
  selectedGroupId?: string;
  workspaceRootPath: string;
  formatRelativeDate: (value: string) => string;
}>();

const emit = defineEmits<{
  close: [];
  selectGroup: [groupId: string];
}>();

type ReuseFilter = "all" | AssetReuseLocation;
type ReuseSortMode = "usage" | "recent";

const { t } = useAppI18n();
const activeFilter = ref<ReuseFilter>("all");
const sortMode = ref<ReuseSortMode>("usage");

const filterOptions: Array<{ value: ReuseFilter; label: string }> = [
  { value: "all", label: "全部" },
  { value: "input", label: "输入" },
  { value: "output", label: "结果" },
  { value: "field", label: "字段" },
];

const sortOptions: Array<{ value: ReuseSortMode; label: string }> = [
  { value: "usage", label: "次数" },
  { value: "recent", label: "最近" },
];

function groupMatchesFilter(group: AssetReuseGroup) {
  if (activeFilter.value === "all") {
    return true;
  }

  if (activeFilter.value === "input") {
    return group.inputCount > 0;
  }

  if (activeFilter.value === "output") {
    return group.outputCount > 0;
  }

  return group.fieldCount > 0;
}

const filteredGroups = computed(() => {
  const groups = props.groups.filter(groupMatchesFilter);
  return [...groups].sort((left, right) => {
    if (sortMode.value === "recent") {
      const latestDiff = Date.parse(right.latestUsedAt) - Date.parse(left.latestUsedAt);
      if (latestDiff !== 0) {
        return latestDiff;
      }
    }

    const recordDiff = right.recordCount - left.recordCount;
    if (recordDiff !== 0) {
      return recordDiff;
    }

    const occurrenceDiff = right.occurrenceCount - left.occurrenceCount;
    if (occurrenceDiff !== 0) {
      return occurrenceDiff;
    }

    return Date.parse(right.latestUsedAt) - Date.parse(left.latestUsedAt);
  });
});

watch(
  filteredGroups,
  (groups) => {
    if (!groups.some((group) => group.id === props.selectedGroupId)) {
      emit("selectGroup", groups[0]?.id ?? "");
    }
  },
  { immediate: true },
);

function occurrencePreviewUrl(group: AssetReuseGroup) {
  const occurrence = group.occurrences[0];
  const asset = occurrence?.asset;
  if (!asset || !occurrence) {
    return "";
  }

  return (
    buildEmbeddedAssetPreviewUrl(asset.kind, asset.mimeType, asset.embeddedDataBase64 || asset.embeddedBase64) ||
    buildRecordAssetPreviewUrl(props.workspaceRootPath, occurrence.recordId, asset.relativePath) ||
    (isRemoteUrl(asset.source) ? asset.source.trim() : "") ||
    buildLocalAssetPreviewUrl(asset.source) ||
    ""
  );
}

function groupTypeLabel(group: AssetReuseGroup) {
  if (group.kind === "video") {
    return t("视频");
  }

  if (group.kind === "json") {
    return "JSON";
  }

  return t("图片");
}

function groupUsageSummary(group: AssetReuseGroup) {
  return t("{count} 个复用项目", { count: group.recordCount });
}

function groupLocationSummary(group: AssetReuseGroup) {
  return [
    group.inputCount ? t("输入 {count}", { count: group.inputCount }) : "",
    group.outputCount ? t("结果 {count}", { count: group.outputCount }) : "",
    group.fieldCount ? t("字段 {count}", { count: group.fieldCount }) : "",
  ]
    .filter(Boolean)
    .join(" / ");
}

function groupInitial(group: AssetReuseGroup) {
  return groupTypeLabel(group).trim().slice(0, 1).toUpperCase();
}

function cardVideo(event: Event) {
  const target = event.currentTarget;
  if (!(target instanceof HTMLElement)) {
    return null;
  }

  return target.querySelector("video");
}

function playCardVideo(event: Event) {
  const video = cardVideo(event);
  if (!video) {
    return;
  }

  video.muted = true;
  void video.play().catch(() => undefined);
}

function pauseCardVideo(event: Event) {
  const video = cardVideo(event);
  if (!video) {
    return;
  }

  video.pause();
}
</script>

<template>
  <aside class="flex h-full min-h-0 w-full flex-col border-r border-[var(--line)] bg-[rgba(246,242,235,0.84)]">
    <header class="shrink-0 border-b border-[var(--line)] px-3 py-3">
      <div class="flex items-center justify-between gap-2">
        <h2 class="min-w-0 truncate text-sm font-semibold text-[var(--ink)]">{{ t("素材复用") }}</h2>
        <button class="shrink-0 border border-[var(--line)] bg-white/70 px-2 py-1 text-xs text-[var(--ink)]" type="button" @click="emit('close')">
          {{ t("关闭") }}
        </button>
      </div>

      <div class="mt-3 flex flex-wrap gap-1">
        <button
          v-for="option in filterOptions"
          :key="option.value"
          type="button"
          class="border px-2 py-1 text-xs transition"
          :class="activeFilter === option.value ? 'border-[var(--ink)] bg-[var(--ink)] text-white' : 'border-[var(--line)] bg-white/70 text-[var(--ink)] hover:bg-white'"
          @click="activeFilter = option.value"
        >
          {{ t(option.label) }}
        </button>
      </div>

      <div class="mt-2 flex flex-wrap gap-1">
        <button
          v-for="option in sortOptions"
          :key="option.value"
          type="button"
          class="border px-2 py-1 text-xs transition"
          :class="sortMode === option.value ? 'border-[var(--ink)] bg-[var(--ink)] text-white' : 'border-[var(--line)] bg-white/70 text-[var(--ink)] hover:bg-white'"
          @click="sortMode = option.value"
        >
          {{ t(option.label) }}
        </button>
      </div>
    </header>

    <div v-if="filteredGroups.length" class="panel-scroll min-h-0 flex-1 overflow-y-auto px-3 py-3">
      <button
        v-for="group in filteredGroups"
        :key="group.id"
        type="button"
        class="group relative mb-3 block w-full overflow-hidden rounded-[8px] border bg-[rgba(18,16,13,0.92)] text-left shadow-[0_12px_28px_rgba(31,24,18,0.12)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_rgba(31,24,18,0.18)]"
        :class="props.selectedGroupId === group.id ? 'border-[#d58a43] shadow-[0_18px_34px_rgba(194,120,48,0.24)]' : 'border-white/80'"
        @click="emit('selectGroup', group.id)"
        @focusin="playCardVideo"
        @focusout="pauseCardVideo"
        @pointerenter="playCardVideo"
        @pointerleave="pauseCardVideo"
      >
        <span class="relative block aspect-[16/10] w-full overflow-hidden bg-[rgba(18,16,13,0.94)]">
          <img
            v-if="group.kind === 'image' && occurrencePreviewUrl(group)"
            :src="occurrencePreviewUrl(group)"
            :alt="group.label"
            class="h-full w-full object-contain"
          />
          <video
            v-else-if="group.kind === 'video' && occurrencePreviewUrl(group)"
            :src="occurrencePreviewUrl(group)"
            class="h-full w-full object-contain"
            muted
            loop
            playsinline
            preload="metadata"
          ></video>

          <span v-else class="absolute inset-0 flex items-center justify-center">
            <span class="text-5xl font-semibold text-white/32">{{ groupInitial(group) }}</span>
          </span>

          <span class="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.04),rgba(0,0,0,0.1)_46%,rgba(0,0,0,0.76))]"></span>
          <span
            v-if="props.selectedGroupId === group.id"
            class="absolute inset-0 border-2 border-[#d58a43]"
          ></span>
          <span
            v-if="props.selectedGroupId === group.id"
            class="absolute inset-x-0 bottom-0 z-[3] h-1 bg-[#d58a43]"
          ></span>

          <span class="absolute inset-x-0 bottom-0 z-[2] grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 p-3 text-white">
            <span class="min-w-0">
              <span class="block truncate text-sm font-semibold leading-5">{{ groupUsageSummary(group) }}</span>
              <span class="mt-1 block truncate text-xs font-medium text-white/72">{{ groupLocationSummary(group) }}</span>
            </span>
            <span class="shrink-0 text-xs font-semibold text-white/84">{{ groupTypeLabel(group) }}</span>
          </span>
        </span>
      </button>
    </div>

    <div v-else class="flex min-h-0 flex-1 items-center justify-center px-3 py-5 text-sm text-[var(--muted)]">
      {{ t("暂无复用素材") }}
    </div>
  </aside>
</template>
