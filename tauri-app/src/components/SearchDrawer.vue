<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import EntityIcon from "./EntityIcon.vue";
import { useAppI18n } from "../lib/appLanguage";
import { resolveEntityIconColor, type EntityIconColor } from "../lib/entityColors";
import { requestEscapeQuickClose, useDialogQuickCloseRequester } from "../lib/dialogQuickClose";

type SearchEntityFilter = "all" | "folder" | "collection" | "project";
type SearchResultKind = "folder" | "collection" | "project";

interface SearchScopeOption {
  value: string;
  label: string;
}

interface SearchRecentEntry {
  id: string;
  query: string;
  scopeLabel: string;
  entityFilter: SearchEntityFilter;
}

interface SearchResultItem {
  id: string;
  kind: SearchResultKind;
  typeLabel: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  path: string;
}

const props = defineProps<{
  open: boolean;
  query: string;
  scopeOptions: SearchScopeOption[];
  scopeValue: string;
  entityFilter: SearchEntityFilter;
  recentSearches: SearchRecentEntry[];
  resultItems: SearchResultItem[];
}>();

const emit = defineEmits<{
  close: [];
  "update:scopeValue": [value: string];
  "update:entityFilter": [value: SearchEntityFilter];
  selectRecent: [id: string];
  selectResult: [payload: { kind: SearchResultKind; id: string }];
}>();

const { t } = useAppI18n();
const requestQuickClose = useDialogQuickCloseRequester();

const entityTabs = computed<Array<{ value: SearchEntityFilter; label: string }>>(() => [
  { value: "all", label: t("全部") },
  { value: "folder", label: t("文件夹") },
  { value: "collection", label: t("集合") },
  { value: "project", label: t("项目") },
]);

function onWindowKeydown(event: KeyboardEvent) {
  if (!props.open) {
    return;
  }

  requestEscapeQuickClose(event, requestQuickClose, () => emit("close"));
}

function recentEntityLabel(value: SearchEntityFilter) {
  if (value === "all") {
    return t("全部");
  }

  if (value === "folder") {
    return t("文件夹");
  }

  if (value === "collection") {
    return t("集合");
  }

  return t("项目");
}

function recentScopeLabel(value: string) {
  const trimmed = value.trim();

  if (trimmed.startsWith("当前视图：")) {
    return t("当前视图：{view}", { view: t(trimmed.slice("当前视图：".length)) });
  }

  if (trimmed.startsWith("当前文件夹：")) {
    return t("当前文件夹：{folder}", { folder: trimmed.slice("当前文件夹：".length) });
  }

  if (trimmed.startsWith("当前集合：")) {
    return t("当前集合：{collection}", { collection: trimmed.slice("当前集合：".length) });
  }

  return t(trimmed);
}

onMounted(() => {
  if (typeof window !== "undefined") {
    window.addEventListener("keydown", onWindowKeydown);
  }
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", onWindowKeydown);
  }
});
</script>

<template>
  <aside class="flex min-h-0 w-full shrink-0 flex-col border-r border-[var(--line)] bg-[var(--pane-bg)]">
    <div class="border-b border-[var(--line)] px-3 py-3">
      <select
        :value="scopeValue"
        class="w-full border border-[var(--line)] bg-white/80 px-3 py-3 text-sm text-[var(--ink)] outline-none"
        @change="emit('update:scopeValue', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="option in scopeOptions" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </select>

      <div class="mt-3 flex flex-wrap gap-2">
        <button
          v-for="tab in entityTabs"
          :key="tab.value"
          type="button"
          class="border px-3 py-1.5 text-sm transition"
          :class="
            entityFilter === tab.value
              ? 'border-[rgba(209,138,68,0.45)] bg-[rgba(209,138,68,0.12)] text-[var(--ink)]'
              : 'border-[var(--line)] bg-white/70 text-[var(--muted)] hover:text-[var(--ink)]'
          "
          @click="emit('update:entityFilter', tab.value)"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <div class="panel-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-3">
      <section v-if="!query.trim() && recentSearches.length" class="space-y-2">
        <p class="text-xs font-semibold tracking-[0.16em] text-[var(--muted)]">{{ t("最近搜索") }}</p>
        <div class="space-y-1">
          <button
            v-for="entry in recentSearches"
            :key="entry.id"
            type="button"
            class="flex w-full flex-col items-start border border-[var(--line)] bg-white/70 px-3 py-3 text-left transition hover:bg-white"
            @click="emit('selectRecent', entry.id)"
          >
            <span class="text-sm font-semibold text-[var(--ink)]">{{ entry.query }}</span>
            <span class="mt-1 text-xs text-[var(--muted)]">
              {{ recentEntityLabel(entry.entityFilter) }} / {{ recentScopeLabel(entry.scopeLabel) }}
            </span>
          </button>
        </div>
      </section>

      <section v-else-if="query.trim()" class="space-y-4">
        <template v-if="resultItems.length">
          <div class="space-y-1">
            <button
              v-for="item in resultItems"
              :key="`${item.kind}:${item.id}`"
              type="button"
              class="grid w-full grid-cols-[76px_minmax(0,1fr)] items-center border border-[var(--line)] bg-white/70 px-3 py-3 text-left transition hover:bg-white"
              @click="emit('selectResult', { kind: item.kind, id: item.id })"
            >
              <span class="flex items-center gap-2 self-center text-xs font-semibold text-[var(--muted)]">
                <EntityIcon
                  :name="item.icon"
                  :kind="item.kind"
                  class="h-4 w-4 shrink-0"
                  :color="resolveEntityIconColor(item.iconColor, item.kind, item.id)"
                />
                {{ item.typeLabel }}
              </span>
              <span class="min-w-0">
                <span class="block text-sm font-semibold text-[var(--ink)]">{{ item.title }}</span>
                <span class="mt-1 block whitespace-normal break-all text-xs text-[var(--muted)]">{{ item.path }}</span>
              </span>
            </button>
          </div>
        </template>

        <p v-else class="px-1 text-sm text-[var(--muted)]">{{ t("无结果") }}</p>
      </section>
    </div>
  </aside>
</template>
