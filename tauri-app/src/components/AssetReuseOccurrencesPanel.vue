<script setup lang="ts">
import { useAppI18n } from "../lib/appLanguage";
import type { AssetReuseGroup, AssetReuseOccurrence } from "../lib/assetReuse";

const props = defineProps<{
  group: AssetReuseGroup | null;
  selectedOccurrenceId?: string | null;
  formatRelativeDate: (value: string) => string;
}>();

const emit = defineEmits<{
  focusOccurrence: [occurrence: AssetReuseOccurrence];
}>();

const { t } = useAppI18n();

function occurrencePath(occurrence: AssetReuseOccurrence) {
  return occurrence.folderPath || occurrence.collectionTitle;
}

function occurrenceLocationLabel(occurrence: AssetReuseOccurrence) {
  return occurrence.location === "field" ? occurrence.fieldLabel || occurrence.locationLabel : t(occurrence.locationLabel);
}
</script>

<template>
  <aside class="flex h-full min-h-0 w-full flex-col border-r border-[var(--line)] bg-[rgba(250,247,241,0.78)]">
    <template v-if="props.group">
      <div class="panel-scroll min-h-0 flex-1 overflow-y-auto">
        <button
          v-for="occurrence in props.group.occurrences"
          :key="occurrence.id"
          type="button"
          class="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-[var(--line)] px-3 py-3 text-left transition"
          :class="props.selectedOccurrenceId === occurrence.id ? 'bg-white/82' : 'bg-transparent hover:bg-white/58'"
          @click="emit('focusOccurrence', occurrence)"
        >
          <span class="min-w-0">
            <span class="block truncate text-sm font-semibold text-[var(--ink)]">{{ occurrence.recordTitle || t("未命名项目") }}</span>
            <span class="mt-1 block truncate text-xs text-[var(--muted)]">{{ occurrencePath(occurrence) }}</span>
          </span>
          <span class="text-right text-xs leading-5 text-[var(--muted)]">
            <span class="block">{{ occurrenceLocationLabel(occurrence) }}</span>
            <span class="block">{{ props.formatRelativeDate(occurrence.recordCreatedAt) }}</span>
          </span>
        </button>
      </div>
    </template>
  </aside>
</template>
