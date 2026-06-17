<script setup lang="ts">
import type { AssetReuseOccurrence } from "../lib/assetReuse";
import { useAppI18n } from "../lib/appLanguage";

defineProps<{
  statusLabel: string;
  statusClass: string;
  fileLabel: string;
  displayUrl: string;
  attachmentMeta: string;
  textValue: string;
  isImporting: boolean;
  importProgressValue: number;
  importProgressLabel: string;
  importFailed: boolean;
  importErrorLabel: string;
  hasReuse: boolean;
  reuseButtonLabel: string;
  reuseExpanded: boolean;
  occurrences: AssetReuseOccurrence[];
  formatRelativeDate: (value: string) => string;
}>();

const emit = defineEmits<{
  toggleReuse: [];
  focusOccurrence: [occurrence: AssetReuseOccurrence];
}>();

const emptyLabel = "-";
const { t, label: knownLabel } = useAppI18n();

function textOrFallback(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : emptyLabel;
}

function occurrenceTitle(occurrence: AssetReuseOccurrence) {
  return textOrFallback(occurrence.recordTitle);
}

function occurrenceLocation(occurrence: AssetReuseOccurrence) {
  return occurrence.location === "field"
    ? textOrFallback(occurrence.fieldLabel || occurrence.locationLabel)
    : knownLabel(occurrence.locationLabel);
}

function occurrencePath(occurrence: AssetReuseOccurrence) {
  return occurrence.folderPath || occurrence.collectionTitle || emptyLabel;
}
</script>

<template>
  <aside class="border border-[var(--line)] bg-[rgba(249,245,239,0.78)] px-3 py-3">
    <div class="flex flex-wrap items-center gap-2">
      <span class="border px-2 py-1 text-xs font-medium" :class="statusClass">
        {{ statusLabel }}
      </span>
      <button
        v-if="hasReuse"
        class="border border-[rgba(209,138,68,0.36)] bg-[rgba(209,138,68,0.1)] px-2 py-1 text-xs font-medium text-[var(--ink)] transition hover:bg-[rgba(209,138,68,0.16)]"
        type="button"
        @click.stop="emit('toggleReuse')"
      >
        {{ reuseButtonLabel }}
      </button>
    </div>

    <div v-if="isImporting" class="mt-3 space-y-2">
      <div class="h-2 overflow-hidden bg-[rgba(31,24,18,0.08)]">
        <div
          class="h-full bg-[var(--accent)] transition-all duration-200"
          :style="{ width: `${importProgressValue}%` }"
        ></div>
      </div>
      <p class="text-xs text-[var(--muted)]">{{ importProgressLabel }}</p>
    </div>

    <div class="mt-3 space-y-1 text-xs leading-5 text-[var(--muted)]">
      <p class="break-all">
        <span class="text-[var(--ink)]">{{ t("文件") }}</span>
        {{ fileLabel }}
      </p>
      <p v-if="displayUrl" class="break-all">
        <span class="text-[var(--ink)]">URL</span>
        {{ displayUrl }}
      </p>
      <p v-if="attachmentMeta" class="break-all">{{ attachmentMeta }}</p>
      <p v-if="textValue" class="whitespace-pre-wrap break-words">
        <span class="text-[var(--ink)]">{{ t("文本") }}</span>
        {{ textValue }}
      </p>
      <p v-if="importFailed" class="break-words text-[#c0564f]">
        {{ importErrorLabel }}
      </p>
    </div>

    <div v-if="reuseExpanded" class="mt-3 divide-y divide-[var(--line)] border border-[var(--line)] bg-white/72">
      <button
        v-for="occurrence in occurrences"
        :key="occurrence.id"
        class="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 px-3 py-2 text-left text-sm transition hover:bg-black/5"
        type="button"
        @click="emit('focusOccurrence', occurrence)"
      >
        <span class="min-w-0">
          <span class="block truncate font-medium text-[var(--ink)]">{{ occurrenceTitle(occurrence) }}</span>
          <span class="block truncate text-xs text-[var(--muted)]">{{ occurrencePath(occurrence) }}</span>
        </span>
        <span class="text-right text-xs leading-5 text-[var(--muted)]">
          <span class="block">{{ occurrenceLocation(occurrence) }}</span>
          <span class="block">{{ formatRelativeDate(occurrence.recordCreatedAt) }}</span>
        </span>
      </button>
    </div>
  </aside>
</template>
