<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  buildEmbeddedAssetPreviewUrl,
  buildLocalAssetPreviewUrl,
  buildRecordAssetPreviewUrl,
  isRemoteUrl,
} from "../lib/assetImport";
import { useAppI18n } from "../lib/appLanguage";
import {
  clearBackdropPointerStart,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  requestEscapeQuickClose,
  useDialogQuickCloseRequester,
} from "../lib/dialogQuickClose";
import type { DuplicateProjectCandidate, ProjectDuplicateGroup } from "../lib/projectDuplicates";

type DuplicateScopeOption = {
  value: string;
  label: string;
  folderId?: string | null;
  depth?: number;
  selectable?: boolean;
};

type DuplicateGroupKind = "exact" | "result";

const props = defineProps<{
  open: boolean;
  scopeValue: string;
  scopeOptions: DuplicateScopeOption[];
  exactGroups: ProjectDuplicateGroup[];
  resultGroups: ProjectDuplicateGroup[];
  activeKind: DuplicateGroupKind;
  selectedGroupId?: string;
  isScanning?: boolean;
  workspaceRootPath: string;
}>();

const emit = defineEmits<{
  close: [];
  "update:scopeValue": [value: string];
  "update:activeKind": [value: DuplicateGroupKind];
  selectGroup: [groupId: string];
}>();

const { t } = useAppI18n();
const requestQuickClose = useDialogQuickCloseRequester();
const isScopeBrowserOpen = ref(false);
const duplicateKindOptions: Array<{ value: DuplicateGroupKind; label: string }> = [
  { value: "exact", label: "完全重复" },
  { value: "result", label: "结果重复" },
];
const activeGroups = computed(() => (props.activeKind === "exact" ? props.exactGroups : props.resultGroups));
const selectedScopeOption = computed(() =>
  props.scopeOptions.find((option) => option.value === props.scopeValue) ?? props.scopeOptions[0] ?? null,
);
const selectedScopeLabel = computed(() => selectedScopeOption.value?.label ?? t("全部"));

type DuplicateResultAsset = DuplicateProjectCandidate["resultAssets"][number];

watch(
  activeGroups,
  (groups) => {
    if (!groups.some((group) => group.id === props.selectedGroupId)) {
      emit("selectGroup", groups[0]?.id ?? "");
    }
  },
  { immediate: true },
);

function normalizeText(value?: string | null) {
  return value?.trim() ?? "";
}

function normalizeLowerText(value?: string | null) {
  return normalizeText(value).toLowerCase();
}

function normalizeRemoteUrl(value?: string | null) {
  const trimmed = normalizeText(value);
  if (!/^https?:\/\//i.test(trimmed)) {
    return "";
  }

  try {
    const url = new URL(trimmed);
    url.protocol = url.protocol.toLowerCase();
    url.hostname = url.hostname.toLowerCase();
    url.hash = "";
    return url.toString();
  } catch {
    return trimmed;
  }
}

function hashText(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function parseResultDuplicateKey(key: string) {
  const firstSeparator = key.indexOf(":");
  const secondSeparator = key.indexOf(":", firstSeparator + 1);
  if (firstSeparator < 0 || secondSeparator < 0) {
    return null;
  }

  return {
    mode: key.slice(0, firstSeparator),
    assetKind: key.slice(firstSeparator + 1, secondSeparator),
    value: key.slice(secondSeparator + 1),
  };
}

function resultAssetMatchesGroupKey(group: ProjectDuplicateGroup, asset: DuplicateResultAsset) {
  const parsedKey = parseResultDuplicateKey(group.key);
  if (!parsedKey || parsedKey.assetKind !== asset.kind) {
    return false;
  }

  if (parsedKey.mode === "checksum") {
    return normalizeLowerText(asset.checksum) === parsedKey.value;
  }

  if (parsedKey.mode === "url") {
    return [asset.originalSource, asset.source].some((source) => normalizeRemoteUrl(source) === parsedKey.value);
  }

  if (parsedKey.mode === "embedded") {
    const embedded = normalizeText(asset.embeddedDataBase64 || asset.embeddedBase64);
    return !!embedded && hashText(embedded) === parsedKey.value;
  }

  return false;
}

function resultDuplicateAssetForRecord(group: ProjectDuplicateGroup, record: DuplicateProjectCandidate) {
  return record.resultAssets.find((asset) => resultAssetMatchesGroupKey(group, asset)) ?? null;
}

function formatAssetBytes(sizeBytes?: number) {
  if (typeof sizeBytes !== "number" || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return "";
  }

  if (sizeBytes < 1024) {
    return `${Math.round(sizeBytes)} B`;
  }

  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} KB`;
  }

  if (sizeBytes < 1024 * 1024 * 1024) {
    return `${(sizeBytes / 1024 / 1024).toFixed(2)} MB`;
  }

  return `${(sizeBytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function resultAssetSourceLabel(asset: DuplicateResultAsset) {
  return (
    normalizeText(asset.originalFileName) ||
    normalizeText(asset.originalSource) ||
    normalizeText(asset.source) ||
    normalizeText(asset.mimeType)
  );
}

function resultDuplicateAssetLabel(group: ProjectDuplicateGroup, record: DuplicateProjectCandidate) {
  const asset = resultDuplicateAssetForRecord(group, record);
  if (!asset) {
    return "";
  }

  return [
    asset.kind.toUpperCase(),
    resultAssetSourceLabel(asset),
    normalizeText(asset.size) || formatAssetBytes(asset.sizeBytes),
    normalizeText(asset.duration),
    normalizeText(asset.resolution),
  ]
    .filter(Boolean)
    .join(" / ");
}

function groupKindLabel(group: ProjectDuplicateGroup) {
  return group.kind === "exact" ? t("完全重复") : t("结果");
}

function assetPreviewUrl(record: DuplicateProjectCandidate, asset: DuplicateResultAsset) {
  return (
    buildRecordAssetPreviewUrl(props.workspaceRootPath, record.id, asset.relativePath) ||
    buildEmbeddedAssetPreviewUrl(asset.kind, asset.mimeType, asset.embeddedDataBase64 || asset.embeddedBase64) ||
    (isRemoteUrl(asset.source) ? asset.source.trim() : "") ||
    buildLocalAssetPreviewUrl(asset.source)
  );
}

function groupPreviewAsset(group: ProjectDuplicateGroup) {
  if (group.kind === "result") {
    for (const record of group.records) {
      const asset = resultDuplicateAssetForRecord(group, record);
      if (asset && assetPreviewUrl(record, asset)) {
        return { record, asset };
      }
    }
  }

  for (const record of group.records) {
    const asset =
      record.resultAssets.find((item) => item.kind === "video" && assetPreviewUrl(record, item)) ??
      record.resultAssets.find((item) => item.kind === "image" && assetPreviewUrl(record, item)) ??
      record.resultAssets.find((item) => assetPreviewUrl(record, item)) ??
      null;
    if (asset) {
      return { record, asset };
    }
  }

  return null;
}

function groupPreviewUrl(group: ProjectDuplicateGroup) {
  const preview = groupPreviewAsset(group);
  return preview ? assetPreviewUrl(preview.record, preview.asset) : "";
}

function groupPreviewKind(group: ProjectDuplicateGroup) {
  return groupPreviewAsset(group)?.asset.kind ?? "";
}

function groupAssetLabel(group: ProjectDuplicateGroup) {
  if (group.kind !== "result") {
    return "";
  }

  const record = group.records.find((record) => resultDuplicateAssetForRecord(group, record));
  return record ? resultDuplicateAssetLabel(group, record) : "";
}

function groupCountLabel(group: ProjectDuplicateGroup) {
  return t("{count} 个重复项目", { count: group.records.length });
}

function groupInitial(group: ProjectDuplicateGroup) {
  return groupKindLabel(group).trim().slice(0, 1).toUpperCase();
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

function openScopeBrowser() {
  isScopeBrowserOpen.value = true;
}

function closeScopeBrowser() {
  isScopeBrowserOpen.value = false;
}

function selectScope(option: DuplicateScopeOption) {
  if (option.selectable === false) {
    return;
  }

  emit("update:scopeValue", option.value);
  closeScopeBrowser();
}
</script>

<template>
  <aside v-if="props.open" class="flex h-full min-h-0 w-full flex-col border-r border-[var(--line)] bg-[rgba(246,242,235,0.84)]">
    <header class="shrink-0 border-b border-[var(--line)] px-3 py-3">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <h2 class="truncate text-sm font-semibold text-[var(--ink)]">{{ t("重复检测") }}</h2>
        </div>
        <button class="shrink-0 border border-[var(--line)] bg-white/70 px-2 py-1 text-xs text-[var(--ink)]" type="button" @click="emit('close')">
          {{ t("关闭") }}
        </button>
      </div>

      <div class="mt-3 flex flex-wrap gap-1">
        <button
          v-for="option in duplicateKindOptions"
          :key="option.value"
          type="button"
          class="border px-2 py-1 text-xs transition"
          :class="props.activeKind === option.value ? 'border-[var(--ink)] bg-[var(--ink)] text-white' : 'border-[var(--line)] bg-white/70 text-[var(--ink)] hover:bg-white'"
          @click="emit('update:activeKind', option.value)"
        >
          {{ t(option.label) }}
          <span class="ml-1 opacity-72">{{ option.value === "exact" ? props.exactGroups.length : props.resultGroups.length }}</span>
        </button>
      </div>

      <div class="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <button
          type="button"
          class="min-w-0 truncate border border-[var(--line)] bg-white/70 px-2 py-1.5 text-left text-xs text-[var(--ink)] transition hover:bg-white"
          @click="openScopeBrowser"
        >
          {{ selectedScopeLabel }}
        </button>
        <button
          type="button"
          class="shrink-0 border border-[var(--line)] bg-white/70 px-2 py-1.5 text-xs text-[var(--ink)] transition hover:bg-white"
          @click="openScopeBrowser"
        >
          {{ t("浏览") }}
        </button>
      </div>

      <p class="mt-2 text-xs text-[var(--muted)]">{{ props.isScanning ? t("检测中") : t("检测完成") }}</p>
    </header>

    <div v-if="activeGroups.length" class="panel-scroll min-h-0 flex-1 overflow-y-auto px-3 py-3">
      <button
        v-for="group in activeGroups"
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
            v-if="groupPreviewKind(group) === 'image' && groupPreviewUrl(group)"
            :src="groupPreviewUrl(group)"
            :alt="groupKindLabel(group)"
            class="h-full w-full object-contain"
          />
          <video
            v-else-if="groupPreviewKind(group) === 'video' && groupPreviewUrl(group)"
            :src="groupPreviewUrl(group)"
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
              <span class="block truncate text-sm font-semibold leading-5">{{ groupCountLabel(group) }}</span>
              <span v-if="groupAssetLabel(group)" class="mt-1 block truncate text-xs font-medium text-white/72">
                {{ groupAssetLabel(group) }}
              </span>
            </span>
            <span class="shrink-0 text-xs font-semibold text-white/84">{{ groupKindLabel(group) }}</span>
          </span>
        </span>
      </button>
    </div>

    <div v-else class="flex min-h-0 flex-1 items-center justify-center px-3 py-5 text-sm text-[var(--muted)]">
      {{ props.activeKind === "exact" ? t("未发现重复项目") : t("未发现结果重复") }}
    </div>

    <div
      v-if="isScopeBrowserOpen"
      class="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(18,16,13,0.22)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, closeScopeBrowser)"
      @pointercancel="clearBackdropPointerStart"
      @keydown.escape.stop="requestEscapeQuickClose($event, requestQuickClose, closeScopeBrowser)"
    >
      <section class="flex max-h-[78vh] w-full max-w-[520px] flex-col border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_70px_rgba(31,24,18,0.2)]">
        <header class="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <h3 class="text-base font-semibold text-[var(--ink)]">{{ t("浏览") }}</h3>
          <button
            type="button"
            class="flex h-9 w-9 items-center justify-center text-2xl leading-none text-[var(--muted)] transition hover:bg-white/60 hover:text-[var(--ink)]"
            @click="closeScopeBrowser"
          >
            ×
          </button>
        </header>
        <div class="panel-scroll min-h-0 overflow-y-auto px-2 py-2">
          <button
            v-for="option in props.scopeOptions"
            :key="option.value"
            type="button"
            class="actrl-control-radius flex w-full items-center gap-2 px-2 py-2 text-left text-sm transition"
            :class="[
              props.scopeValue === option.value
                ? 'bg-[rgba(209,138,68,0.12)] text-[var(--ink)]'
                : 'text-[var(--ink)] hover:bg-white/60',
              option.selectable === false ? 'cursor-default opacity-45 hover:bg-transparent' : '',
            ]"
            :style="{ paddingLeft: `${8 + (option.depth ?? 0) * 16}px` }"
            @click="selectScope(option)"
          >
            <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
          </button>
        </div>
      </section>
    </div>
  </aside>
</template>
