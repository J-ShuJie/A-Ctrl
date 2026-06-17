<script setup lang="ts">
import { Check, ChevronDown, X } from "lucide-vue-next";
import { computed, ref, watch, onMounted } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import type { ExportMediaScope } from "../lib/workspacePersistence";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  clearBackdropPointerStart,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  useDialogQuickCloseRequester,
} from "../lib/dialogQuickClose";

type ExportType = "package" | "word" | "outputs" | "inputs" | "all";
type ExportPackageMode = "separate" | "bundle";

type ExportPackageFileNameItem = {
  key: string;
  title: string;
  fileName: string;
};

const PACKAGE_FILE_EXTENSION = ".actrl";
const WORD_FILE_EXTENSION = ".docx";

const props = defineProps<{
  open: boolean;
  projectTitle: string;
  packagePath: string;
  packagePathMode?: "file" | "directory";
  packageMode: ExportPackageMode;
  canBundlePackage?: boolean;
  packageFileNameItems?: ExportPackageFileNameItem[];
  mediaPath: string;
  wordPath: string;
  wordPathMode?: "file" | "directory";
  defaultDirectory: string;
  packageBusy: boolean;
  mediaBusy: boolean;
  wordBusy: boolean;
  packageStatus: string;
  mediaStatus: string;
  wordStatus: string;
  mediaScope: ExportMediaScope;
  packageProgress: number;
  mediaProgress: number;
  wordProgress: number;
}>();

const emit = defineEmits<{
  close: [];
  "update:packagePath": [path: string];
  "update:packageMode": [mode: ExportPackageMode];
  "update:packageFileName": [key: string, fileName: string];
  "update:mediaPath": [path: string];
  "update:wordPath": [path: string];
  "update:mediaScope": [scope: ExportMediaScope];
  exportPackage: [];
  exportMedia: [scope: ExportMediaScope];
  exportWord: [];
}>();

const requestQuickClose = useDialogQuickCloseRequester();
const { t } = useAppI18n();

function close() {
  emit("close");
}

interface DirectoryOption {
  path: string;
  isDefault: boolean;
}

const selectedType = ref<ExportType>("package");
const recentDirs = ref<string[]>([]);
const isDropdownOpen = ref(false);

const isBusy = computed(() => props.packageBusy || props.mediaBusy || props.wordBusy);
const isPackageType = computed(() => selectedType.value === "package");
const isWordType = computed(() => selectedType.value === "word");
const isPackageDirectory = computed(() => isPackageType.value && props.packagePathMode === "directory");
const isWordDirectory = computed(() => isWordType.value && props.wordPathMode === "directory");
const hasSeparatePackageFileNames = computed(
  () => isPackageType.value && props.packageMode === "separate" && !!props.packageFileNameItems?.length,
);
const nameFieldLabel = computed(() => ((isPackageType.value && !isPackageDirectory.value) || (isWordType.value && !isWordDirectory.value) ? t("文件名") : t("文件夹")));
const busyTitle = computed(() => (props.packageBusy ? t("工程导出中") : props.wordBusy ? t("Word 导出中") : t("媒体导出中")));
const busyProgress = computed(() => (props.packageBusy ? props.packageProgress : props.wordBusy ? props.wordProgress : props.mediaProgress));

const isDone = computed(() => {
  if (selectedType.value === "package") {
    return !!props.packageStatus && !props.packageBusy && props.packageProgress >= 100;
  }

  if (selectedType.value === "word") {
    return !!props.wordStatus && !props.wordBusy && props.wordProgress >= 100;
  }

  return !!props.mediaStatus && !props.mediaBusy && props.mediaProgress >= 100;
});

const currentStatus = computed(() => {
  return selectedType.value === "package" ? props.packageStatus : selectedType.value === "word" ? props.wordStatus : props.mediaStatus;
});

const currentPath = computed({
  get: () => selectedType.value === "package" ? props.packagePath : selectedType.value === "word" ? props.wordPath : props.mediaPath,
  set: (val) => {
    if (selectedType.value === "package") {
      emit("update:packagePath", val);
    } else if (selectedType.value === "word") {
      emit("update:wordPath", val);
    } else {
      emit("update:mediaPath", val);
    }
  }
});

function stripNameSuffix(name: string, suffix: string) {
  return name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
}

const pathParts = computed(() => {
  const p = currentPath.value || "";
  if (isPackageDirectory.value) {
    return { dir: p, name: "" };
  }

  // Find the last separator. Handle both Windows and Unix
  const lastSlash = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  if (lastSlash >= 0) {
    return { dir: p.substring(0, lastSlash), name: p.substring(lastSlash + 1) };
  }
  return { dir: "", name: p };
});

const currentNameSuffix = computed(() => {
  if (isPackageDirectory.value) {
    return "";
  }

  return isPackageType.value ? PACKAGE_FILE_EXTENSION : isWordType.value && !isWordDirectory.value ? WORD_FILE_EXTENSION : t("文件夹");
});

const editableName = computed({
  get: () => {
    if (isPackageType.value) {
      if (isPackageDirectory.value) {
        return pathParts.value.name;
      }

      return stripNameSuffix(pathParts.value.name, PACKAGE_FILE_EXTENSION);
    }

    if (isWordType.value && !isWordDirectory.value) {
      return stripNameSuffix(pathParts.value.name, WORD_FILE_EXTENSION);
    }

    return pathParts.value.name;
  },
  set: (value: string) => {
    const nextName =
      isPackageType.value && !isPackageDirectory.value
        ? `${value}${PACKAGE_FILE_EXTENSION}`
        : isWordType.value && !isWordDirectory.value
          ? `${value}${WORD_FILE_EXTENSION}`
          : value;
    if (pathParts.value.dir) {
      updatePathParts(pathParts.value.dir, nextName);
      return;
    }

    currentPath.value = nextName;
  },
});

const directoryOptions = computed<DirectoryOption[]>(() => {
  const options: DirectoryOption[] = [];
  const seen = new Set<string>();

  const appendOption = (path: string, isDefault = false) => {
    const trimmed = path.trim();
    if (!trimmed || seen.has(trimmed)) {
      return;
    }

    seen.add(trimmed);
    options.push({ path: trimmed, isDefault });
  };

  appendOption(props.defaultDirectory, true);
  for (const dir of recentDirs.value) {
    appendOption(dir);
  }

  return options;
});

function updatePathParts(dir: string, name: string) {
  if (!dir) return;
  if (isPackageDirectory.value) {
    currentPath.value = dir.replace(/[\\/]+$/g, "");
    return;
  }

  const separator = dir.includes("\\") || dir.match(/^[a-zA-Z]:/) ? "\\" : "/";
  const cleanDir = dir.endsWith(separator) ? dir : dir + separator;
  currentPath.value = cleanDir + name;
}

function describeDirectory(path: string) {
  const normalized = path.replace(/[\\/]+$/, "");
  const lastSlash = Math.max(normalized.lastIndexOf("/"), normalized.lastIndexOf("\\"));
  if (lastSlash < 0) {
    return {
      name: normalized,
      parent: "",
    };
  }

  return {
    name: normalized.slice(lastSlash + 1) || normalized,
    parent: normalized.slice(0, lastSlash),
  };
}

onMounted(() => {
  loadRecentDirs();
});

function loadRecentDirs() {
  try {
    const saved = localStorage.getItem("recentExportDirs");
    if (saved) {
      recentDirs.value = JSON.parse(saved);
    }
  } catch (e) {
    // ignore
  }
}

function saveRecentDir(dir: string) {
  if (!dir) return;
  const dirs = recentDirs.value.filter(d => d !== dir);
  dirs.unshift(dir);
  if (dirs.length > 5) dirs.pop(); // Keep up to 5
  recentDirs.value = dirs;
  try {
    localStorage.setItem("recentExportDirs", JSON.stringify(dirs));
  } catch (e) {}
}

async function handleBrowse() {
  try {
    const selectedDir = await openDialog({
      title: t("选择导出位置"),
      directory: true,
      multiple: false,
    });
    const outputDir = Array.isArray(selectedDir) ? selectedDir[0] : selectedDir;
    if (outputDir) {
      updatePathParts(outputDir, pathParts.value.name);
      saveRecentDir(outputDir);
    }
  } catch (e) {
    console.error("Browse dialog failed", e);
  } finally {
    isDropdownOpen.value = false;
  }
}

function selectDirectory(dir: string) {
  updatePathParts(dir, pathParts.value.name);
  saveRecentDir(dir);
  isDropdownOpen.value = false;
}

function updatePackageMode(value: string) {
  if (value === "separate" || value === "bundle") {
    emit("update:packageMode", value);
  }
}

function updatePackageFileName(key: string, value: string) {
  emit("update:packageFileName", key, `${value}${PACKAGE_FILE_EXTENSION}`);
}

function handleExport() {
  const dir = pathParts.value.dir;
  saveRecentDir(dir);

  if (selectedType.value === "package") {
    emit("exportPackage");
  } else if (selectedType.value === "word") {
    emit("exportWord");
  } else {
    emit("exportMedia", selectedType.value as ExportMediaScope);
  }
}

async function handleOpenFolder() {
  try {
    // revealItemInDir will open the explorer and select the specific file/folder
    await revealItemInDir(currentPath.value);
  } catch (e) {
    console.error("Failed to open folder", e);
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      selectedType.value = "package";
      isDropdownOpen.value = false;
      loadRecentDirs();
    }
  },
);

watch(selectedType, (val) => {
  if (val !== "package" && val !== "word") {
    emit("update:mediaScope", val as ExportMediaScope);
  }
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[90] flex items-start justify-center bg-[rgba(18,16,13,0.26)] px-4 py-4 sm:items-center"
      @pointerdown="markBackdropPointerStart"
      @pointerup="isBusy ? clearBackdropPointerStart($event) : requestBackdropQuickClose($event, requestQuickClose, close)"
      @pointercancel="clearBackdropPointerStart"
    >
      <section class="relative flex max-h-[calc(100vh-32px)] w-full max-w-[640px] min-h-0 flex-col overflow-hidden border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_60px_rgba(31,24,18,0.18)]">
        <header class="flex h-14 shrink-0 items-center justify-between border-b border-[var(--line)] px-5">
          <h2 class="text-lg font-semibold text-[var(--ink)]">{{ t("导出项目") }}</h2>
          <button
            class="grid h-8 w-8 place-items-center text-[var(--muted)] transition hover:bg-[rgba(28,22,14,0.06)] hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-40"
            type="button"
            :disabled="isBusy"
            @click="emit('close')"
          >
            <X class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
          </button>
        </header>

        <div class="relative min-h-0 flex-1 overflow-y-auto p-6 space-y-6">
          <!-- Close dropdown when clicking outside -->
          <div v-if="isDropdownOpen" class="fixed inset-0 z-0" @click="isDropdownOpen = false"></div>

          <!-- Project Name -->
          <div class="relative z-10">
            <div class="mb-2 text-sm font-semibold text-[var(--ink)]">{{ t("当前项目") }}</div>
            <div class="text-sm text-[var(--ink)] bg-[rgba(28,22,14,0.04)] px-3 py-2 border border-[var(--line)]">{{ projectTitle }}</div>
          </div>

          <div
            v-if="hasSeparatePackageFileNames"
            class="relative z-10"
          >
            <div class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("文件名") }}</div>
            <div class="space-y-2">
              <div
                v-for="item in packageFileNameItems"
                :key="item.key"
                class="flex min-w-0"
              >
                <div class="flex min-w-0 flex-1">
                  <input
                    class="min-w-0 flex-1 border border-[var(--line)] border-r-0 bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[rgba(28,22,14,0.32)]"
                    type="text"
                    :value="stripNameSuffix(item.fileName, PACKAGE_FILE_EXTENSION)"
                    :disabled="isBusy"
                    @input="updatePackageFileName(item.key, ($event.target as HTMLInputElement).value)"
                  />
                  <span
                    class="shrink-0 border border-[var(--line)] bg-[rgba(28,22,14,0.04)] px-3 py-2 text-sm text-[var(--muted)]"
                  >
                    {{ PACKAGE_FILE_EXTENSION }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Path Selection -->
          <div class="relative z-10">
            <div class="mb-2 text-sm font-semibold text-[var(--ink)]">{{ t("导出路径") }}</div>
            
            <div class="space-y-3">
              <!-- File Name -->
              <div v-if="!hasSeparatePackageFileNames" class="flex items-center gap-3">
                <span class="text-sm text-[var(--muted)] w-14 shrink-0">{{ nameFieldLabel }}</span>
                <div class="flex min-w-0 flex-1">
                  <input
                    class="min-w-0 flex-1 border bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[rgba(28,22,14,0.32)]"
                    :class="'border-[var(--line)] border-r-0'"
                    type="text"
                    :value="editableName"
                    @input="editableName = ($event.target as HTMLInputElement).value"
                    :disabled="isBusy"
                  />
                  <span
                    v-if="currentNameSuffix"
                    class="shrink-0 border border-[var(--line)] bg-[rgba(28,22,14,0.04)] px-3 py-2 text-sm text-[var(--muted)]"
                  >
                    {{ currentNameSuffix }}
                  </span>
                </div>
              </div>

              <!-- Directory Dropdown -->
              <div class="relative flex" :class="hasSeparatePackageFileNames ? '' : 'items-center gap-3'">
                <span v-if="!hasSeparatePackageFileNames" class="text-sm text-[var(--muted)] w-14 shrink-0">{{ t("选择位置") }}</span>
                <div class="relative flex min-w-0 flex-1 gap-2">
                  <div class="relative flex-1">
                    <div
                      class="flex w-full items-center justify-between border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] cursor-pointer"
                      @click="!isBusy && (isDropdownOpen = !isDropdownOpen)"
                    >
                      <span class="truncate pr-2" dir="rtl" style="text-align: left;">&lrm;{{ pathParts.dir || t("请选择位置...") }}</span>
                      <ChevronDown class="h-4 w-4 shrink-0 text-[var(--muted)]" aria-hidden="true" />
                    </div>
                    
                    <!-- Dropdown Menu -->
                    <div v-if="isDropdownOpen" class="absolute left-0 right-0 top-full mt-1 border border-[var(--line)] bg-white shadow-[0_12px_24px_rgba(31,24,18,0.12)] z-20">
                      <button
                        v-for="option in directoryOptions"
                        :key="option.path"
                        class="flex w-full items-start justify-between gap-3 px-3 py-3 text-left hover:bg-[rgba(28,22,14,0.06)]"
                        type="button"
                        @click="selectDirectory(option.path)"
                      >
                        <span class="min-w-0 flex-1">
                          <span class="block truncate text-sm font-medium text-[var(--ink)]">
                            {{ describeDirectory(option.path).name }}
                          </span>
                          <span class="mt-1 block truncate text-xs text-[var(--muted)]" dir="rtl" style="text-align: left;">
                            &lrm;{{ describeDirectory(option.path).parent || option.path }}
                          </span>
                        </span>
                        <span
                          v-if="option.isDefault"
                          class="shrink-0 border border-[var(--line)] bg-[rgba(28,22,14,0.04)] px-2 py-1 text-xs text-[var(--muted)]"
                        >
                          {{ t("默认") }}
                        </span>
                      </button>
                    </div>
                  </div>
                  
                  <button
                    class="border border-[var(--line)] bg-[rgba(28,22,14,0.04)] px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-[rgba(28,22,14,0.08)] disabled:opacity-40 flex shrink-0 items-center gap-1 font-medium"
                    type="button"
                    :disabled="isBusy"
                    @click="handleBrowse"
                  >
                    {{ t("浏览...") }}
                  </button>
                </div>
              </div>
              
            </div>
          </div>

          <!-- Export Type -->
          <div class="relative z-0">
            <div class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("导出类型") }}</div>
            <div class="grid grid-cols-2 gap-3">
              <label
                v-for="opt in [
                  { value: 'package', label: t('工程包') },
                  { value: 'word', label: t('Word - 完整') },
                  { value: 'outputs', label: t('媒体 - 结果') },
                  { value: 'inputs', label: t('媒体 - 素材') },
                  { value: 'all', label: t('媒体 - 全部') }
                ]"
                :key="opt.value"
                class="flex cursor-pointer items-center gap-2 border px-4 py-3 transition"
                :class="selectedType === opt.value ? 'border-[var(--ink)] bg-[var(--ink)] text-white' : 'border-[var(--line)] bg-white text-[var(--ink)] hover:bg-[rgba(28,22,14,0.04)]'"
              >
                <input
                  type="radio"
                  name="exportType"
                  :value="opt.value"
                  v-model="selectedType"
                  class="hidden"
                  :disabled="isBusy"
                />
                <span class="text-sm font-medium">{{ opt.label }}</span>
              </label>
            </div>
          </div>

          <div v-if="selectedType === 'package' && canBundlePackage" class="relative z-0">
            <div class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("工程包模式") }}</div>
            <div class="grid grid-cols-2 gap-3">
              <label
                v-for="opt in [
                  { value: 'separate', label: t('分别导出') },
                  { value: 'bundle', label: t('打包导出') }
                ]"
                :key="opt.value"
                class="flex cursor-pointer items-center gap-2 border px-4 py-3 transition"
                :class="packageMode === opt.value ? 'border-[var(--ink)] bg-[var(--ink)] text-white' : 'border-[var(--line)] bg-white text-[var(--ink)] hover:bg-[rgba(28,22,14,0.04)]'"
              >
                <input
                  type="radio"
                  name="packageMode"
                  :value="opt.value"
                  :checked="packageMode === opt.value"
                  class="hidden"
                  :disabled="isBusy"
                  @change="updatePackageMode(opt.value)"
                />
                <span class="text-sm font-medium">{{ opt.label }}</span>
              </label>
            </div>
          </div>

        </div>

        <footer class="flex shrink-0 items-center justify-between border-t border-[var(--line)] bg-[var(--pane-bg-strong)] p-4">
          <div class="text-sm text-[var(--muted)] truncate max-w-[200px]" :title="currentStatus">{{ currentStatus }}</div>
          <div class="flex gap-2">
            <button
              class="px-4 py-2 text-sm text-[var(--muted)] transition hover:text-[var(--ink)] disabled:opacity-40"
              type="button"
              :disabled="isBusy"
              @click="emit('close')"
            >
              {{ t("取消") }}
            </button>
            <button
              class="border border-[var(--line)] bg-[var(--ink)] px-6 py-2 text-sm text-white transition disabled:cursor-not-allowed disabled:opacity-40"
              type="button"
              :disabled="isBusy || !currentPath"
              @click="handleExport"
            >
              {{ t("导出") }}
            </button>
          </div>
        </footer>

        <!-- Progress and Success View -->
        <div
          v-if="isBusy || isDone"
          class="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-[rgba(248,244,238,0.96)]"
        >
          <template v-if="isBusy">
            <div class="w-full max-w-[320px] px-6">
              <div class="text-center text-base font-semibold text-[var(--ink)]">{{ busyTitle }}</div>
              <div class="mt-5 h-2 overflow-hidden rounded-full bg-[rgba(28,22,14,0.08)]">
                <div
                  class="h-full bg-[var(--ink)] transition-all duration-200"
                  :style="{ width: `${busyProgress}%` }"
                ></div>
              </div>
              <div class="mt-3 text-center text-sm text-[var(--ink)]">{{ busyProgress }}%</div>
            </div>
          </template>
          
          <template v-else-if="isDone">
            <div class="flex flex-col items-center">
              <div class="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--ink)] text-white">
                <Check class="h-8 w-8" aria-hidden="true" />
              </div>
              <div class="text-lg font-semibold text-[var(--ink)] mb-2">{{ t("导出完成") }}</div>
              <div class="text-sm text-[var(--muted)] mb-8 px-8 text-center break-all max-w-[400px]">
                {{ currentStatus }}
              </div>
              <div class="flex gap-3">
                <button
                  class="border border-[var(--line)] bg-white px-5 py-2 text-sm text-[var(--ink)] transition hover:bg-[rgba(28,22,14,0.04)]"
                  type="button"
                  @click="emit('close')"
                >
                  {{ t("关闭") }}
                </button>
                <button
                  class="border border-[var(--line)] bg-[var(--ink)] px-5 py-2 text-sm text-white transition hover:opacity-90"
                  type="button"
                  @click="handleOpenFolder"
                >
                  {{ t("打开文件夹位置") }}
                </button>
              </div>
            </div>
          </template>
        </div>
      </section>
    </div>
  </Teleport>
</template>
