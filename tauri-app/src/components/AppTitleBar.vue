<script setup lang="ts">
import { ChevronRight, Copy, Minus, Search, Square, X } from "lucide-vue-next";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useAppI18n } from "../lib/appLanguage";

type CreateKind = "folder" | "collection" | "project";

interface SortOption {
  value: string;
  label: string;
}

const props = defineProps<{
  language: string;
  currentLanguageLabel: string;
  searchQuery: string;
  searchPlaceholder: string;
  isSearchOpen: boolean;
  searchPanelWidth: number;
  isFilterActive: boolean;
  activeFilterCount: number;
  filterSummary: string[];
  canEditProject: boolean;
  canOpenCurrentProjectFolder: boolean;
  canExportCurrentProject: boolean;
  isBatchSelectionMode: boolean;
  isCompareViewOpen: boolean;
  isAssetReuseViewOpen: boolean;
  isDuplicateDetectionOpen: boolean;
  canCreateCollection: boolean;
  canCreateProject: boolean;
  sortMode: string;
  sortOptions: SortOption[];
  isWindowMaximized: boolean;
}>();

const emit = defineEmits<{
  "update:language": [value: string];
  "update:searchQuery": [value: string];
  "update:sortMode": [value: string];
  "open-settings": [];
  openImport: [];
  openSearch: [];
  closeSearch: [];
  openFilter: [];
  clearFilter: [];
  editCurrentProject: [];
  createPreset: [];
  managePresets: [];
  openCurrentProjectFolder: [];
  openExport: [];
  openDuplicateCheck: [];
  toggleCompareView: [];
  toggleAssetReuseView: [];
  toggleBatchSelectionMode: [];
  create: [kind: CreateKind];
  minimize: [];
  startDrag: [];
  toggleMaximize: [];
  close: [];
}>();

const { t } = useAppI18n();

const isFileMenuOpen = ref(false);
const fileMenuRef = ref<HTMLElement | null>(null);
const isSortMenuOpen = ref(false);
const isEditMenuOpen = ref(false);
const editMenuRef = ref<HTMLElement | null>(null);
const isCreateMenuOpen = ref(false);
const createMenuRef = ref<HTMLElement | null>(null);
const isFilterSummaryOpen = ref(false);
const filterSummaryRef = ref<HTMLElement | null>(null);
let filterSummaryCloseTimer: ReturnType<typeof setTimeout> | null = null;

function onSearchInput(event: Event) {
  emit("update:searchQuery", (event.target as HTMLInputElement).value);
}

function submitSearch() {
  if (!props.searchQuery.trim()) {
    return;
  }

  emit("openSearch");
}

function handleSearchIconClick() {
  if (props.isSearchOpen) {
    emit("closeSearch");
    return;
  }

  submitSearch();
}

function toggleCreateMenu() {
  closeFileMenu();
  closeEditMenu();
  isCreateMenuOpen.value = !isCreateMenuOpen.value;
}

function closeCreateMenu() {
  isCreateMenuOpen.value = false;
}

function toggleFileMenu() {
  closeCreateMenu();
  closeEditMenu();
  isFileMenuOpen.value = !isFileMenuOpen.value;
  if (!isFileMenuOpen.value) {
    isSortMenuOpen.value = false;
  }
}

function closeFileMenu() {
  isFileMenuOpen.value = false;
  isSortMenuOpen.value = false;
}

function toggleEditMenu() {
  closeFileMenu();
  closeCreateMenu();
  if (props.isBatchSelectionMode) {
    emit("toggleBatchSelectionMode");
    return;
  }

  isEditMenuOpen.value = !isEditMenuOpen.value;
}

function closeEditMenu() {
  isEditMenuOpen.value = false;
}

function selectCreateKind(kind: CreateKind) {
  closeCreateMenu();
  emit("create", kind);
}

function toggleSortMenu() {
  isSortMenuOpen.value = !isSortMenuOpen.value;
}

function selectSortMode(value: string) {
  emit("update:sortMode", value);
  closeFileMenu();
}

function selectImport() {
  closeFileMenu();
  emit("openImport");
}

function selectCompareView() {
  closeFileMenu();
  emit("toggleCompareView");
}

function selectAssetReuseView() {
  closeFileMenu();
  emit("toggleAssetReuseView");
}

function selectDuplicateCheck() {
  closeFileMenu();
  emit("openDuplicateCheck");
}

function selectOpenCurrentProjectFolder() {
  if (!props.canOpenCurrentProjectFolder) {
    return;
  }

  closeFileMenu();
  emit("openCurrentProjectFolder");
}

function selectExport() {
  if (!props.canExportCurrentProject) {
    return;
  }

  closeFileMenu();
  emit("openExport");
}

function selectEditCurrentProject() {
  if (!props.canEditProject) {
    return;
  }

  closeEditMenu();
  emit("editCurrentProject");
}

function selectBatchSelectionMode() {
  closeEditMenu();
  emit("toggleBatchSelectionMode");
}

function selectCreatePreset() {
  closeEditMenu();
  emit("createPreset");
}

function selectManagePresets() {
  closeEditMenu();
  emit("managePresets");
}

function handleWindowPointerDown(event: PointerEvent) {
  const target = event.target;

  if (createMenuRef.value && target instanceof Node && !createMenuRef.value.contains(target)) {
    closeCreateMenu();
  }

  if (fileMenuRef.value && target instanceof Node && !fileMenuRef.value.contains(target)) {
    closeFileMenu();
  }

  if (editMenuRef.value && target instanceof Node && !editMenuRef.value.contains(target)) {
    closeEditMenu();
  }

  if (
    isFilterSummaryOpen.value &&
    (!filterSummaryRef.value || !(target instanceof Node) || !filterSummaryRef.value.contains(target))
  ) {
    isFilterSummaryOpen.value = false;
  }
}

function openFilterSummary() {
  if (!props.activeFilterCount) {
    return;
  }

  if (filterSummaryCloseTimer) {
    clearTimeout(filterSummaryCloseTimer);
    filterSummaryCloseTimer = null;
  }

  isFilterSummaryOpen.value = true;
}

function queueFilterSummaryClose() {
  if (filterSummaryCloseTimer) {
    clearTimeout(filterSummaryCloseTimer);
  }

  filterSummaryCloseTimer = setTimeout(() => {
    isFilterSummaryOpen.value = false;
    filterSummaryCloseTimer = null;
  }, 180);
}

function closeFilterSummary() {
  if (filterSummaryCloseTimer) {
    clearTimeout(filterSummaryCloseTimer);
    filterSummaryCloseTimer = null;
  }

  isFilterSummaryOpen.value = false;
}

onMounted(() => {
  window.addEventListener("pointerdown", handleWindowPointerDown);
});

onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", handleWindowPointerDown);
  if (filterSummaryCloseTimer) {
    clearTimeout(filterSummaryCloseTimer);
  }
});
</script>

<template>
  <header class="actrl-titlebar flex h-14 shrink-0 items-center gap-3 border-b border-[var(--line)] bg-[var(--surface)] px-3">
    <div class="actrl-titlebar-primary-area relative flex self-stretch items-center gap-1">
      <div class="actrl-titlebar-menu-strip flex self-stretch items-stretch gap-1" :class="props.isSearchOpen ? 'invisible pointer-events-none' : ''">
        <button
          class="actrl-titlebar-button actrl-control-radius flex h-full items-center px-2 text-sm text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
          type="button"
          @click.stop="emit('open-settings')"
        >
          {{ t("设置") }}
        </button>

        <div ref="fileMenuRef" class="relative self-stretch">
          <button
            class="actrl-titlebar-button actrl-control-radius flex h-full items-center px-2 text-sm transition"
            :class="
              isFileMenuOpen
                ? 'bg-black/6 text-[var(--ink)]'
                : 'text-[var(--muted)] hover:bg-black/5 hover:text-[var(--ink)]'
            "
            type="button"
            aria-haspopup="menu"
            :aria-expanded="isFileMenuOpen"
            @click.stop="toggleFileMenu"
          >
            {{ t("文件") }}
          </button>

          <div
            v-if="isFileMenuOpen"
            class="actrl-titlebar-menu actrl-titlebar-menu--dropdown absolute left-0 top-[calc(100%+4px)] z-40 inline-flex flex-col overflow-visible border border-[var(--line)] bg-[var(--surface)] py-1 shadow-[0_10px_24px_rgba(31,24,18,0.14)]"
            role="menu"
          >
            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm text-[var(--ink)] transition hover:bg-black/6"
              type="button"
              role="menuitem"
              @click="selectImport"
            >
              {{ t("导入") }}
            </button>

            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm text-[var(--ink)] transition hover:bg-black/6"
              type="button"
              role="menuitem"
              @click="selectCompareView"
            >
              {{ props.isCompareViewOpen ? t("退出对比视图") : t("对比视图") }}
            </button>

            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm text-[var(--ink)] transition hover:bg-black/6"
              type="button"
              role="menuitem"
              @click="selectAssetReuseView"
            >
              {{ props.isAssetReuseViewOpen ? t("退出素材复用") : t("素材复用") }}
            </button>

            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm text-[var(--ink)] transition hover:bg-black/6"
              type="button"
              role="menuitem"
              @click="selectDuplicateCheck"
            >
              {{ props.isDuplicateDetectionOpen ? t("退出重复检测") : t("重复检测") }}
            </button>

            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm transition"
              type="button"
              role="menuitem"
              :disabled="!props.canOpenCurrentProjectFolder"
              :class="
                props.canOpenCurrentProjectFolder
                  ? 'text-[var(--ink)] hover:bg-black/6'
                  : 'cursor-not-allowed text-[var(--muted)] opacity-60'
              "
              @click="selectOpenCurrentProjectFolder"
            >
              {{ t("打开当前项目文件夹") }}
            </button>

            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm transition"
              type="button"
              role="menuitem"
              :disabled="!props.canExportCurrentProject"
              :class="
                props.canExportCurrentProject
                  ? 'text-[var(--ink)] hover:bg-black/6'
                  : 'cursor-not-allowed text-[var(--muted)] opacity-60'
              "
              @click="selectExport"
            >
              {{ t("导出") }}
            </button>

            <div class="actrl-titlebar-submenu-anchor relative">
              <button
                class="actrl-titlebar-menu-item flex w-full items-center justify-between gap-6 whitespace-nowrap px-3 py-1.5 text-left text-sm text-[var(--ink)] transition hover:bg-black/6"
                type="button"
                role="menuitem"
                @click.stop="toggleSortMenu"
              >
                <span>{{ t("排序方式") }}</span>
                <ChevronRight class="h-3 w-3" :stroke-width="1.8" aria-hidden="true" />
              </button>

              <div
                v-if="isSortMenuOpen"
                class="actrl-titlebar-menu actrl-titlebar-menu--submenu absolute left-[calc(100%+4px)] top-0 z-50 inline-flex min-w-[148px] flex-col overflow-hidden border border-[var(--line)] bg-[var(--surface)] py-1 shadow-[0_10px_24px_rgba(31,24,18,0.14)]"
                role="menu"
              >
                <button
                  v-for="option in sortOptions"
                  :key="option.value"
                  class="actrl-titlebar-menu-item flex items-center justify-between gap-4 whitespace-nowrap px-3 py-1.5 text-left text-sm transition hover:bg-black/6"
                  :class="sortMode === option.value ? 'text-[var(--ink)]' : 'text-[var(--muted)]'"
                  type="button"
                  role="menuitemradio"
                  :aria-checked="sortMode === option.value"
                  @click.stop="selectSortMode(option.value)"
                >
                  <span>{{ option.label }}</span>
                  <span class="text-[var(--ink)]">{{ sortMode === option.value ? "\u2713" : "" }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div ref="editMenuRef" class="relative self-stretch">
          <button
            class="actrl-titlebar-button actrl-control-radius flex h-full items-center px-2 text-sm transition"
            :class="
              props.isBatchSelectionMode
                ? 'bg-[rgba(184,76,61,0.12)] text-[var(--danger,#b84c3d)] hover:bg-[rgba(184,76,61,0.18)]'
                : 'text-[var(--muted)] hover:bg-black/5 hover:text-[var(--ink)]'
            "
            type="button"
            aria-haspopup="menu"
            :aria-expanded="isEditMenuOpen"
            @click.stop="toggleEditMenu"
          >
            {{ props.isBatchSelectionMode ? t("退出") : t("编辑") }}
          </button>

          <div
            v-if="isEditMenuOpen"
            class="actrl-titlebar-menu actrl-titlebar-menu--dropdown absolute left-0 top-[calc(100%+4px)] z-40 inline-flex flex-col overflow-hidden border border-[var(--line)] bg-[var(--surface)] py-1 shadow-[0_10px_24px_rgba(31,24,18,0.14)]"
            role="menu"
          >
            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm text-[var(--ink)] transition hover:bg-black/6"
              type="button"
              role="menuitem"
              @click="selectBatchSelectionMode"
            >
              {{ t("批量选择") }}
            </button>
            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm transition"
              :class="
                props.canEditProject
                  ? 'text-[var(--ink)] hover:bg-black/6'
                  : 'cursor-not-allowed text-[var(--muted)] opacity-60'
              "
              type="button"
              role="menuitem"
              :disabled="!props.canEditProject"
              @click="selectEditCurrentProject"
            >
              {{ t("编辑当前项目详细信息") }}
            </button>
            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm text-[var(--ink)] transition hover:bg-black/6"
              type="button"
              role="menuitem"
              @click="selectCreatePreset"
            >
              {{ t("新建预案") }}
            </button>
            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm text-[var(--ink)] transition hover:bg-black/6"
              type="button"
              role="menuitem"
              @click="selectManagePresets"
            >
              {{ t("预案管理") }}
            </button>
          </div>
        </div>

        <div ref="createMenuRef" class="relative self-stretch">
          <button
            class="actrl-titlebar-button actrl-control-radius flex h-full items-center px-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
            :class="isCreateMenuOpen ? 'bg-black/6' : ''"
            type="button"
            aria-haspopup="menu"
            :aria-expanded="isCreateMenuOpen"
            @click.stop="toggleCreateMenu"
          >
            <span>{{ t("新建") }}</span>
          </button>

          <div
            v-if="isCreateMenuOpen"
            class="actrl-titlebar-menu actrl-titlebar-menu--dropdown absolute left-0 top-[calc(100%+4px)] z-40 inline-flex flex-col overflow-hidden border border-[var(--line)] bg-[var(--surface)] py-1 shadow-[0_10px_24px_rgba(31,24,18,0.14)]"
            role="menu"
          >
            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm text-[var(--ink)] transition hover:bg-black/6"
              type="button"
              role="menuitem"
              @click="selectCreateKind('folder')"
            >
              {{ t("文件夹") }}
            </button>

            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm transition"
              :class="
                props.canCreateCollection
                  ? 'text-[var(--ink)] hover:bg-black/6'
                  : 'cursor-not-allowed text-[var(--muted)] opacity-60'
              "
              type="button"
              role="menuitem"
              :disabled="!props.canCreateCollection"
              @click="selectCreateKind('collection')"
            >
              {{ t("集合") }}
            </button>

            <button
              class="actrl-titlebar-menu-item whitespace-nowrap px-3 py-1.5 text-left text-sm transition"
              :class="
                props.canCreateProject
                  ? 'text-[var(--ink)] hover:bg-black/6'
                  : 'cursor-not-allowed text-[var(--muted)] opacity-60'
              "
              type="button"
              role="menuitem"
              :disabled="!props.canCreateProject"
              @click="selectCreateKind('project')"
            >
              {{ t("项目") }}
            </button>
          </div>
        </div>

        <div class="actrl-titlebar-filter-wrap relative self-stretch" @pointerenter="openFilterSummary" @pointerleave="queueFilterSummaryClose">
          <button
            class="actrl-titlebar-button actrl-titlebar-filter-button actrl-control-radius relative flex h-full items-center px-2 text-sm transition"
            :class="
              isFilterActive
                ? 'bg-[rgba(209,138,68,0.12)] text-[var(--ink)] shadow-[0_0_0_1px_rgba(209,138,68,0.22),0_0_18px_rgba(209,138,68,0.16)]'
                : 'text-[var(--muted)] hover:bg-black/5 hover:text-[var(--ink)]'
            "
            type="button"
            :data-active="isFilterActive ? 'true' : 'false'"
            @click="emit('openFilter')"
          >
            <span>{{ t("筛选") }}</span>
            <span
              v-if="activeFilterCount"
              class="actrl-titlebar-filter-count absolute right-1 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--ink)] px-1 text-[10px] font-semibold leading-none text-white"
            >
              {{ activeFilterCount }}
            </span>
          </button>

          <div
            v-if="activeFilterCount && isFilterSummaryOpen"
            ref="filterSummaryRef"
            class="actrl-titlebar-filter-summary actrl-titlebar-menu--dropdown absolute left-0 top-[calc(100%+8px)] z-50 w-[320px] border border-[var(--line)] bg-[var(--surface)] p-3 shadow-[0_18px_40px_rgba(31,24,18,0.18)]"
          >
            <div class="space-y-2">
              <p class="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">
                {{ t("已应用的筛选") }}
              </p>
              <div class="max-h-[220px] space-y-1 overflow-y-auto">
                <div v-for="item in filterSummary" :key="item" class="flex items-start gap-2 text-sm text-[var(--ink)]">
                  <span class="mt-[2px] text-[var(--accent)]">{{ "\u2713" }}</span>
                  <span class="min-w-0 flex-1 break-words">{{ item }}</span>
                </div>
              </div>
            </div>

            <div class="mt-3 flex gap-2 border-t border-[var(--line)] pt-3">
              <button
                class="actrl-titlebar-summary-button flex-1 border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                type="button"
                @click="
                  closeFilterSummary();
                  emit('openFilter');
                "
              >
                {{ t("更改筛选") }}
              </button>
              <button
                class="actrl-titlebar-summary-button actrl-titlebar-summary-button--primary flex-1 border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-sm text-white"
                type="button"
                @click="
                  closeFilterSummary();
                  emit('clearFilter');
                "
              >
                {{ t("取消筛选") }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        class="actrl-titlebar-search relative ml-2 h-9 w-[320px] min-w-[240px] max-w-[36vw] shrink-0"
        :class="props.isSearchOpen ? 'invisible pointer-events-none' : ''"
      >
        <div
          class="actrl-titlebar-search-box flex h-9 w-full items-center gap-2 rounded-[8px] border border-[var(--line)] bg-white/82 px-3 text-sm text-[var(--muted)]"
        >
          <input
            :value="searchQuery"
            class="w-full min-w-0 bg-transparent outline-none placeholder:text-[var(--muted)]"
            :placeholder="searchPlaceholder"
            @keydown.enter.prevent="submitSearch"
            @input="onSearchInput"
          />
          <button
            class="actrl-titlebar-search-icon flex h-5 w-5 shrink-0 items-center justify-center text-[var(--muted)] transition hover:text-[var(--ink)]"
            type="button"
            @click="handleSearchIconClick"
          >
            <X v-if="props.isSearchOpen" class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
            <Search v-else class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div v-if="props.isSearchOpen" class="actrl-titlebar-search-overlay absolute inset-y-0 left-0 right-0 z-10 flex items-center overflow-visible">
        <div class="actrl-titlebar-search-box actrl-titlebar-search-box--expanded flex h-9 w-full items-center gap-2 rounded-[8px] border border-[var(--line)] bg-white/82 px-3 text-sm text-[var(--muted)]">
          <input
            :value="searchQuery"
            class="w-full min-w-0 bg-transparent outline-none placeholder:text-[var(--muted)]"
            :placeholder="searchPlaceholder"
            @keydown.enter.prevent="submitSearch"
            @input="onSearchInput"
          />
          <button
            class="actrl-titlebar-search-icon flex h-5 w-5 shrink-0 items-center justify-center text-[var(--muted)] transition hover:text-[var(--ink)]"
            type="button"
            @click="handleSearchIconClick"
          >
            <X class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

      <div
        class="actrl-titlebar-drag-region min-w-[72px] flex-1 self-stretch cursor-grab select-none active:cursor-grabbing"
        @mousedown.left="emit('startDrag')"
        @dblclick.stop="emit('toggleMaximize')"
      ></div>

    <div class="actrl-titlebar-window-controls flex shrink-0 items-stretch self-stretch">
      <button
        class="actrl-titlebar-window-button actrl-control-radius grid h-full w-11 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
        type="button"
        :aria-label="t('最小化')"
        @click="emit('minimize')"
      >
        <Minus class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
      </button>

      <button
        class="actrl-titlebar-window-button actrl-control-radius grid h-full w-11 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
        type="button"
        :aria-label="props.isWindowMaximized ? t('恢复') : t('最大化')"
        @click="emit('toggleMaximize')"
      >
        <Copy v-if="props.isWindowMaximized" class="h-4 w-4 -scale-x-100" :stroke-width="1.8" aria-hidden="true" />
        <Square v-else class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
      </button>

      <button
        class="actrl-titlebar-window-button actrl-titlebar-window-button--close -mr-3 grid h-full w-11 place-items-center text-[var(--muted)] transition hover:bg-[#cf5234] hover:text-white"
        type="button"
        :aria-label="t('关闭')"
        @click="emit('close')"
      >
        <X class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
      </button>
    </div>
  </header>
</template>

<style>
html[data-appearance-preset="hardYellow"] .actrl-titlebar {
  box-sizing: border-box;
  width: 100%;
  height: 60px;
  margin: 0;
  border: 2px solid #0f172a;
  border-top: 0;
  border-right: 0;
  border-left: 0;
  border-radius: 0;
  background:
    radial-gradient(circle at 14% 18%, rgba(255, 255, 255, 0.34), transparent 24%),
    #f6d765;
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.10);
  color: #0f172a;
  gap: 12px;
  padding: 8px 10px;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu-strip,
html[data-appearance-preset="hardYellow"] .actrl-titlebar-window-controls {
  gap: 8px;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-button,
html[data-appearance-preset="hardYellow"] .actrl-titlebar-window-button {
  height: 42px;
  min-width: 44px;
  border: 2px solid #0f172a;
  border-radius: 12px;
  background: #fff8db !important;
  color: #0f172a !important;
  font-size: 0.875rem;
  font-weight: 900;
  line-height: 1;
  box-shadow: none;
  transition:
    transform 140ms ease,
    background-color 140ms ease,
    color 140ms ease;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-button {
  padding: 0 14px;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-button:hover,
html[data-appearance-preset="hardYellow"] .actrl-titlebar-window-button:hover {
  transform: translateY(-1px);
  background: #fffdf2 !important;
  color: #0f172a !important;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-button:active,
html[data-appearance-preset="hardYellow"] .actrl-titlebar-window-button:active {
  transform: translateY(0);
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-button[aria-expanded="true"],
html[data-appearance-preset="hardYellow"] .actrl-titlebar-filter-button[data-active="true"] {
  background: #fffdf2 !important;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-filter-count {
  top: -7px;
  right: -7px;
  min-width: 18px;
  height: 18px;
  border: 2px solid #0f172a;
  background: #2563eb;
  color: #ffffff;
  font-weight: 900;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-search {
  height: 48px;
  width: min(430px, 34vw);
  max-width: 430px;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-search-box {
  height: 48px;
  border: 2px solid #0f172a;
  border-radius: 14px;
  background: #fff6cf !important;
  color: #475569;
  transition:
    background-color 140ms ease,
    box-shadow 140ms ease;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-search-box:focus-within {
  background: #fffdf4 !important;
  box-shadow: inset 0 0 0 2px rgba(15, 23, 42, 0.12);
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-search-box input {
  color: #0f172a;
  font-weight: 700;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-search-box input::placeholder {
  color: #64748b;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-search-icon {
  color: #475569;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-search-icon:hover {
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-drag-region {
  border-radius: 14px;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu,
html[data-appearance-preset="hardYellow"] .actrl-titlebar-filter-summary {
  position: absolute;
  display: inline-flex;
  overflow: visible !important;
  min-width: 236px;
  flex-direction: column;
  gap: 8px;
  border: 2px solid #0f172a;
  border-radius: 20px;
  background: #fffdf2 !important;
  padding: 12px !important;
  color: #0f172a;
  box-shadow: 0 18px 40px rgba(15, 23, 42, 0.16);
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu--dropdown {
  top: calc(100% + 12px) !important;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu--dropdown::before,
html[data-appearance-preset="hardYellow"] .actrl-titlebar-filter-summary::before {
  content: "";
  position: absolute;
  top: -8px;
  left: 26px;
  width: 14px;
  height: 14px;
  transform: rotate(45deg);
  border-left: 2px solid #0f172a;
  border-top: 2px solid #0f172a;
  background: #fffdf2;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu--submenu {
  top: 0 !important;
  left: calc(100% + 12px) !important;
  min-width: 172px;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu--submenu::before {
  content: "";
  position: absolute;
  top: 20px;
  left: -8px;
  width: 14px;
  height: 14px;
  transform: rotate(45deg);
  border-left: 2px solid #0f172a;
  border-bottom: 2px solid #0f172a;
  background: #fffdf2;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-submenu-anchor {
  width: 100%;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu-item {
  width: 100%;
  min-height: 42px;
  justify-content: space-between;
  border: 2px solid #0f172a;
  border-radius: 12px;
  background: #fff8db !important;
  color: #0f172a !important;
  font-size: 0.875rem;
  font-weight: 900;
  line-height: 1.2;
  transition:
    transform 140ms ease,
    background-color 140ms ease,
    color 140ms ease;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu-item:hover:not(:disabled),
html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu-item:focus-visible {
  transform: translateX(1px);
  background: #fff1ad !important;
  color: #0f172a !important;
  outline: none;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-menu-item:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-filter-summary {
  width: 320px;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-filter-summary p,
html[data-appearance-preset="hardYellow"] .actrl-titlebar-filter-summary div {
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-summary-button {
  min-height: 40px;
  border: 2px solid #0f172a;
  border-radius: 12px;
  background: #fff8db !important;
  color: #0f172a !important;
  font-weight: 900;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-summary-button:hover {
  background: #fff1ad !important;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-summary-button--primary {
  background: #0f172a !important;
  color: #ffffff !important;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-window-button--close {
  margin-right: 0 !important;
}

html[data-appearance-preset="hardYellow"] .actrl-titlebar-window-button--close:hover {
  border-color: #0f172a;
  background: #cf5234 !important;
  color: #ffffff !important;
}
</style>
