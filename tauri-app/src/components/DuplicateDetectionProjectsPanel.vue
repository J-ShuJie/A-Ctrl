<script setup lang="ts">
import { useAppI18n } from "../lib/appLanguage";
import type { ProjectDuplicateGroup } from "../lib/projectDuplicates";

const props = defineProps<{
  group: ProjectDuplicateGroup | null;
  selectedRecordId?: string | null;
}>();

const emit = defineEmits<{
  focusProject: [recordId: string];
  deleteProject: [recordId: string];
}>();

const { t } = useAppI18n();

function recordPath(record: ProjectDuplicateGroup["records"][number]) {
  return record.folderPath || record.collectionTitle;
}
</script>

<template>
  <aside class="flex h-full min-h-0 w-full flex-col border-r border-[var(--line)] bg-[rgba(250,247,241,0.78)]">
    <template v-if="props.group">
      <div class="panel-scroll min-h-0 flex-1 overflow-y-auto">
        <div
          v-for="record in props.group.records"
          :key="record.id"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-[var(--line)] px-3 py-3 transition"
          :class="props.selectedRecordId === record.id ? 'bg-white/82' : 'bg-transparent hover:bg-white/58'"
        >
          <button class="min-w-0 text-left" type="button" @click="emit('focusProject', record.id)">
            <span class="block truncate text-sm font-semibold text-[var(--ink)]">{{ record.title || t("未命名项目") }}</span>
            <span class="mt-1 block truncate text-xs text-[var(--muted)]">{{ recordPath(record) }}</span>
          </button>

          <button
            class="shrink-0 border border-[rgba(184,76,61,0.32)] px-2.5 py-1.5 text-xs text-[var(--danger,#b84c3d)] transition hover:bg-[rgba(184,76,61,0.08)]"
            type="button"
            @click.stop="emit('deleteProject', record.id)"
          >
            {{ t("删除") }}
          </button>
        </div>
      </div>
    </template>
  </aside>
</template>
