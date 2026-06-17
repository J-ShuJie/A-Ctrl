<script setup lang="ts">
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { ArrowDown, ArrowUp, Download, Plus, Trash2, ChevronRight, List, PanelRightClose, PanelRightOpen, Search, X } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import ColorValueDialog from "./ColorValueDialog.vue";
import EntityIcon from "./EntityIcon.vue";
import ManualPanel from "./ManualPanel.vue";
import {
  getAppLanguageDisplayLabel,
  getAppLanguageNativeLabel,
  isAppLanguage,
  useAppI18n,
} from "../lib/appLanguage";
import { BASIC_PROJECT_PRESET } from "../lib/projectPresets";
import {
  clearBackdropPointerStart,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  useDialogQuickCloseRequester,
} from "../lib/dialogQuickClose";
import type { ProjectPreset } from "../types/library";
import type { AppLanguage } from "../types/library";
import {
  defaultRadiusScale,
  radiusScaleValues,
  type AppearanceSettings,
} from "../lib/uiPack";
import type { AppearancePackView } from "../stores/appearance";
import {
  ALL_ENTITY_ICON_OPTIONS,
  isKnownEntityIconName,
  normalizeFavoriteEntityIcons,
} from "../lib/entityIcons";
import {
  FALLBACK_ENTITY_ICON_CUSTOM_COLOR,
  normalizeFavoriteEntityColors,
  normalizeHexColor,
} from "../lib/entityColors";
import { MANUAL_SECTIONS } from "../lib/manualContent";

type SettingsSection = "general" | "manual" | "appearance" | "icons" | "presets" | "storage" | "trash" | "licenses";

interface StringOption {
  value: string;
  label: string;
}

interface NumberOption {
  value: number;
  label: string;
}

interface OpenSourceAcknowledgement {
  name: string;
  license: string;
}

interface AppearancePresetOption {
  id: string;
  label: string;
}

interface SettingsSearchResult {
  id: string;
  title: string;
  context: string;
  section: SettingsSection;
  manualSectionId?: string;
  keywords: string[];
}

const props = defineProps<{
  open: boolean;
  language: string;
  languageOptions: StringOption[];
  trashAutoDeleteDays: number;
  trashAutoDeleteOptions: NumberOption[];
  homeStorageLabel: string;
  trashStorageLabel: string;
  exportDirectory: string;
  usesSoftwareDefaultExportDirectory: boolean;
  systemExportIncludeTrash: boolean;
  systemExportRunning: boolean;
  systemExportProgress: number;
  systemExportStatus: string;
  systemExportPath: string;
  hasTrashItems: boolean;
  presets: ProjectPreset[];
  initialSection?: SettingsSection;
  initialManualSectionId?: string;
  dialogQuickCloseEnabled: boolean;
  detailOutlineDefaultOpen: boolean;
  deleteConfirmEnabled: boolean;
  appearanceSettings: AppearanceSettings;
  appearanceBuiltinPresets: AppearancePresetOption[];
  appearanceInstalledPacks: AppearancePackView[];
  appearanceLoading: boolean;
  appearanceError: string;
  favoriteIcons: string[];
  favoriteColors: string[];
}>();

const emit = defineEmits<{
  close: [];
  "update:language": [value: string];
  "update:trashAutoDeleteDays": [value: number];
  "update:dialogQuickCloseEnabled": [value: boolean];
  "update:detailOutlineDefaultOpen": [value: boolean];
  "update:deleteConfirmEnabled": [value: boolean];
  setAppearanceBuiltinPreset: [value: string];
  setAppearancePack: [value: string];
  setAppearancePackPreset: [value: string];
  disableAppearancePack: [];
  setAppearanceDensity: [value: string];
  setAppearanceFontScale: [value: number];
  setAppearanceRadiusScale: [value: number];
  importAppearancePack: [];
  removeAppearancePack: [packId: string];
  "update:favoriteIcons": [value: string[]];
  "update:favoriteColors": [value: string[]];
  "update:systemExportIncludeTrash": [value: boolean];
  changeExportDirectory: [];
  resetExportDirectory: [];
  exportSystemPackage: [];
  exportSystemReadable: [];
  emptyTrash: [];
  restoreTrash: [];
  createPreset: [];
  editPreset: [preset: ProjectPreset];
  copyPreset: [preset: ProjectPreset];
  deletePreset: [presetId: string];
  setDefaultPreset: [presetId: string];
}>();

const requestQuickClose = useDialogQuickCloseRequester();
const { t, label: knownLabel, language: activeLanguage } = useAppI18n();

const activeSection = ref<SettingsSection>("general");
const settingsSearchQuery = ref("");
const activeManualSectionId = ref(MANUAL_SECTIONS[0]?.id ?? "");
const isManualOutlineOpen = ref(true);
const isLanguagePickerOpen = ref(false);
const languageQuery = ref("");
const iconQuery = ref("");
const isColorDialogOpen = ref(false);
const colorDialogMode = ref<"add" | "edit">("add");
const colorDialogEditIndex = ref<number | null>(null);
const colorDialogInitialColor = ref(FALLBACK_ENTITY_ICON_CUSTOM_COLOR);

const sections = computed<Array<{ value: SettingsSection; label: string }>>(() => [
  { value: "icons", label: t("图标与颜色") },
  { value: "general", label: t("通用") },
  { value: "manual", label: t("使用手册") },
  { value: "appearance", label: t("界面") },
  { value: "presets", label: t("预案") },
  { value: "storage", label: t("储存管理") },
  { value: "trash", label: t("回收站管理") },
  { value: "licenses", label: t("开源鸣谢") },
]);
const settingsSearchIsActive = computed(() => normalizeSettingsSearch(settingsSearchQuery.value).length > 0);
const settingsSearchIndex = computed<SettingsSearchResult[]>(() => [
  createSectionSearchResult("icons", [t("图标"), t("颜色"), "Lucide", t("常用颜色"), t("常用图标"), t("自定义颜色")]),
  createSectionSearchResult("general", [t("语言"), t("当前语言"), t("快捷关闭窗口"), t("详情页大纲默认展开"), t("全局删除确认")]),
  createSectionSearchResult("manual", [t("手册"), t("帮助"), t("教程"), t("导入教程")]),
  createSectionSearchResult("appearance", [t("界面方案"), t("UI 外观包"), t("本地调整"), t("密度"), t("字号"), t("圆角"), t("主题"), t("配色")]),
  createSectionSearchResult("presets", [t("预案管理"), t("新建预案"), t("默认")]),
  createSectionSearchResult("storage", [t("默认导出位置"), t("系统级导出"), t("导出 .actrl"), t("导出可读归档"), t("备份")]),
  createSectionSearchResult("trash", [t("回收站"), t("恢复"), t("全部恢复"), t("立刻清空回收站"), t("自动删除时间")]),
  createSectionSearchResult("licenses", [t("开源项目")]),
  createSettingItemSearchResult("general-language", "general", t("当前语言"), [t("语言"), t("中文")]),
  createSettingItemSearchResult("general-quick-close", "general", t("快捷关闭窗口"), [t("弹窗"), "Esc"]),
  createSettingItemSearchResult("general-detail-outline", "general", t("详情页大纲默认展开"), [t("大纲"), t("详情页")]),
  createSettingItemSearchResult("general-delete-confirm", "general", t("全局删除确认"), [t("删除"), t("确认")]),
  createSettingItemSearchResult("appearance-presets", "appearance", t("界面方案"), [t("主题"), t("配色"), t("界面")]),
  createSettingItemSearchResult("appearance-local", "appearance", t("本地调整"), [t("密度"), t("字号"), t("圆角")]),
  createSettingItemSearchResult("icons-favorite-colors", "icons", t("常用颜色"), [t("颜色"), t("自定义颜色")]),
  createSettingItemSearchResult("icons-favorite-icons", "icons", t("常用图标"), [t("图标"), "Lucide"]),
  createSettingItemSearchResult("storage-export-directory", "storage", t("默认导出位置"), [t("导出"), t("备份"), t("储存管理")]),
  createSettingItemSearchResult("storage-system-export", "storage", t("系统级导出"), [t("导出 .actrl"), t("导出可读归档"), t("备份")]),
  ...createManualSearchResults(),
]);
const settingsSearchResults = computed(() => {
  const query = normalizeSettingsSearch(settingsSearchQuery.value);
  if (!query) {
    return [];
  }

  return settingsSearchIndex.value.filter((result) => settingsSearchText(result).includes(query));
});

const presetList = computed(() => (props.presets.length ? props.presets : [BASIC_PROJECT_PRESET]));
const defaultPresetId = computed(() => presetList.value.find((preset) => preset.isDefault)?.id ?? BASIC_PROJECT_PRESET.id);
const densityMarks = computed(() => [
  { value: "compact", label: t("紧凑") },
  { value: "default", label: t("默认") },
  { value: "comfortable", label: t("宽松") },
]);
const fontScaleValues = [0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.1, 1.2, 1.3, 1.4, 1.5];
const radiusScaleMarks = radiusScaleValues;
const normalizedFavoriteIcons = computed(() => normalizeFavoriteEntityIcons(props.favoriteIcons));
const favoriteIconSet = computed(() => new Set(normalizedFavoriteIcons.value));
const normalizedFavoriteColors = computed(() => normalizeFavoriteEntityColors(props.favoriteColors));
const colorDialogTitle = computed(() => (colorDialogMode.value === "edit" ? t("编辑颜色") : t("新增自选颜色")));
const colorDialogUnavailableColors = computed(() =>
  normalizedFavoriteColors.value.filter((_, index) => index !== colorDialogEditIndex.value),
);
const filteredLucideIcons = computed(() => {
  const query = iconQuery.value.trim().toLowerCase();
  if (!query) {
    return ALL_ENTITY_ICON_OPTIONS;
  }

  return ALL_ENTITY_ICON_OPTIONS.filter((option) => option.name.includes(query));
});
const densitySliderIndex = computed(() => {
  const density = props.appearanceSettings.userOverrides.density || "default";
  const index = densityMarks.value.findIndex((mark) => mark.value === density);
  return index >= 0 ? index : 1;
});
const fontScaleSliderIndex = computed(() => nearestScaleIndex(fontScaleValues, props.appearanceSettings.userOverrides.fontScale ?? 1));
const radiusScaleSliderIndex = computed(() => nearestScaleIndex([...radiusScaleValues], props.appearanceSettings.userOverrides.radiusScale ?? defaultRadiusScale));

function markPosition(index: number, total: number) {
  if (total <= 1) {
    return "0%";
  }

  return `${(index / (total - 1)) * 100}%`;
}

function markLabelClass(index: number, total: number) {
  if (index <= 0) {
    return "";
  }

  if (index >= total - 1) {
    return "-translate-x-full text-right";
  }

  return "-translate-x-1/2 text-center";
}

function radiusScaleMarkLabel(value: number) {
  if (value === 0) {
    return t("直角");
  }

  if (value === 4) {
    return t("微圆");
  }

  if (value === defaultRadiusScale) {
    return t("默认");
  }

  if (value === 12) {
    return t("圆润");
  }

  return t("圆形");
}

function fontScalePreviewStyle(value: number) {
  return {
    fontSize: `${14 * value}px`,
    lineHeight: "1.2",
  };
}

function settingSectionLabel(section: SettingsSection) {
  return sections.value.find((item) => item.value === section)?.label ?? section;
}

function settingSectionContext(section: SettingsSection) {
  return `${t("设置")} > ${settingSectionLabel(section)}`;
}

function createSectionSearchResult(section: SettingsSection, keywords: string[]): SettingsSearchResult {
  return {
    id: `section-${section}`,
    title: settingSectionLabel(section),
    context: t("设置"),
    section,
    keywords,
  };
}

function createSettingItemSearchResult(
  id: string,
  section: SettingsSection,
  title: string,
  keywords: string[],
): SettingsSearchResult {
  return {
    id,
    title,
    context: settingSectionContext(section),
    section,
    keywords,
  };
}

function createManualSearchResults(): SettingsSearchResult[] {
  return MANUAL_SECTIONS.flatMap((section) => {
    const sectionTitle = t(section.title);
    const sectionKeywords = [
      ...(section.keywords ?? []).map((keyword) => t(keyword)),
      ...section.articles.flatMap((article) => [
        t(article.title),
        ...(article.keywords ?? []).map((keyword) => t(keyword)),
        ...article.steps.flatMap((step) => [t(step.title), t(step.body)]),
        ...(article.images ?? []).map((image) => t(image.alt)),
      ]),
    ];

    return [
      {
        id: `manual-section-${section.id}`,
        title: sectionTitle,
        context: t("使用手册"),
        section: "manual" as const,
        manualSectionId: section.id,
        keywords: sectionKeywords,
      },
      ...section.articles.map((article) => ({
        id: `manual-article-${article.id}`,
        title: t(article.title),
        context: `${t("使用手册")} > ${sectionTitle}`,
        section: "manual" as const,
        manualSectionId: section.id,
        keywords: [
          ...(article.keywords ?? []).map((keyword) => t(keyword)),
          ...article.steps.flatMap((step) => [t(step.title), t(step.body)]),
          ...(article.images ?? []).map((image) => t(image.alt)),
        ],
      })),
    ];
  });
}

function normalizeSettingsSearch(value: string) {
  return value.trim().toLocaleLowerCase();
}

function settingsSearchText(result: SettingsSearchResult) {
  return normalizeSettingsSearch([result.title, result.context, ...result.keywords].join(" "));
}

function selectSettingsSection(section: SettingsSection) {
  activeSection.value = section;
}

function selectSettingsSearchResult(result: SettingsSearchResult) {
  activeSection.value = result.section;
  if (result.manualSectionId) {
    activeManualSectionId.value = result.manualSectionId;
  }
}

function nearestScaleIndex(values: number[], value: number) {
  let closestIndex = 0;
  let closestDistance = Number.POSITIVE_INFINITY;
  values.forEach((item, index) => {
    const distance = Math.abs(item - value);
    if (distance < closestDistance) {
      closestDistance = distance;
      closestIndex = index;
    }
  });
  return closestIndex;
}

function emitDensitySliderInput(event: Event) {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  const index = Number(target.value);
  const mark = densityMarks.value[index] ?? densityMarks.value[1];
  emit("setAppearanceDensity", mark.value);
}

function emitFontScaleSliderInput(event: Event) {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  const index = Number(target.value);
  emit("setAppearanceFontScale", fontScaleValues[index] ?? 1);
}

function emitRadiusScaleSliderInput(event: Event) {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  const index = Number(target.value);
  emit("setAppearanceRadiusScale", radiusScaleValues[index] ?? defaultRadiusScale);
}

function isBuiltinAppearanceCurrent(id: string) {
  return !props.appearanceSettings.activePackId && props.appearanceSettings.builtinPresetId === id;
}

function isPackPresetCurrent(packId: string, presetId: string) {
  return props.appearanceSettings.activePackId === packId && props.appearanceSettings.activePackPresetId === presetId;
}

function enablePackPreset(packId: string, presetId: string) {
  emit("setAppearancePack", packId);
  emit("setAppearancePackPreset", presetId);
}

function setFavoriteIcons(value: string[]) {
  emit("update:favoriteIcons", normalizeFavoriteEntityIcons(value));
}

function addFavoriteIcon(name: string) {
  if (!isKnownEntityIconName(name) || favoriteIconSet.value.has(name)) {
    return;
  }

  setFavoriteIcons([...normalizedFavoriteIcons.value, name]);
}

function removeFavoriteIcon(name: string) {
  setFavoriteIcons(normalizedFavoriteIcons.value.filter((item) => item !== name));
}

function toggleFavoriteIcon(name: string) {
  if (favoriteIconSet.value.has(name)) {
    removeFavoriteIcon(name);
  } else {
    addFavoriteIcon(name);
  }
}

function moveFavoriteIcon(name: string, direction: -1 | 1) {
  const icons = [...normalizedFavoriteIcons.value];
  const index = icons.indexOf(name);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= icons.length) {
    return;
  }

  const [item] = icons.splice(index, 1);
  icons.splice(nextIndex, 0, item);
  setFavoriteIcons(icons);
}

function setFavoriteColors(value: string[]) {
  emit("update:favoriteColors", normalizeFavoriteEntityColors(value));
}

function openAddFavoriteColorDialog() {
  const color = FALLBACK_ENTITY_ICON_CUSTOM_COLOR;
  colorDialogMode.value = "add";
  colorDialogEditIndex.value = null;
  colorDialogInitialColor.value = color;
  isColorDialogOpen.value = true;
}

function openEditFavoriteColorDialog(index: number) {
  const color = normalizedFavoriteColors.value[index];
  if (!color) {
    return;
  }

  colorDialogMode.value = "edit";
  colorDialogEditIndex.value = index;
  colorDialogInitialColor.value = color;
  isColorDialogOpen.value = true;
}

function closeFavoriteColorDialog() {
  isColorDialogOpen.value = false;
}

function addFavoriteColor(value: string) {
  const color = normalizeHexColor(value);
  if (normalizedFavoriteColors.value.includes(color)) {
    return;
  }

  setFavoriteColors([...normalizedFavoriteColors.value, color]);
}

function updateFavoriteColor(index: number, value: string) {
  const colors = [...normalizedFavoriteColors.value];
  if (index < 0 || index >= colors.length) {
    return;
  }

  colors[index] = normalizeHexColor(value);
  setFavoriteColors(colors);
}

function removeFavoriteColor(index: number) {
  setFavoriteColors(normalizedFavoriteColors.value.filter((_, itemIndex) => itemIndex !== index));
}

function moveFavoriteColor(index: number, direction: -1 | 1) {
  const colors = [...normalizedFavoriteColors.value];
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= colors.length) {
    return;
  }

  const [item] = colors.splice(index, 1);
  colors.splice(nextIndex, 0, item);
  setFavoriteColors(colors);
}

function saveFavoriteColorDialog(value: string) {
  const color = normalizeHexColor(value);
  if (colorDialogMode.value === "edit" && colorDialogEditIndex.value !== null) {
    updateFavoriteColor(colorDialogEditIndex.value, color);
  } else {
    addFavoriteColor(color);
  }

  closeFavoriteColorDialog();
}

function normalizeLanguageSearch(value: string) {
  return value.trim().toLocaleLowerCase();
}

function languageOptionValue(value: string): AppLanguage | null {
  return isAppLanguage(value) ? value : null;
}

function languageDisplayLabel(value: string) {
  const language = languageOptionValue(value);
  return language ? getAppLanguageDisplayLabel(language, activeLanguage.value) : value;
}

function languageNativeLabel(value: string) {
  const language = languageOptionValue(value);
  return language ? getAppLanguageNativeLabel(language) : value;
}

const currentLanguageDisplayLabel = computed(() => languageDisplayLabel(props.language));
const currentLanguageNativeLabel = computed(() => languageNativeLabel(props.language));
const currentLanguageNativeVisible = computed(() => currentLanguageNativeLabel.value !== currentLanguageDisplayLabel.value);

const languagePickerRows = computed(() => {
  const query = normalizeLanguageSearch(languageQuery.value);

  return props.languageOptions
    .map((option) => {
      const displayLabel = languageDisplayLabel(option.value);
      const nativeLabel = languageNativeLabel(option.value);

      return {
        value: option.value,
        displayLabel,
        nativeLabel,
        isActive: option.value === props.language,
      };
    })
    .filter((option) => {
      if (!query) {
        return true;
      }

      return (
        normalizeLanguageSearch(option.displayLabel).includes(query) ||
        normalizeLanguageSearch(option.nativeLabel).includes(query)
      );
    });
});

function openLanguagePicker() {
  languageQuery.value = "";
  isLanguagePickerOpen.value = true;
}

function closeLanguagePicker() {
  isLanguagePickerOpen.value = false;
  languageQuery.value = "";
}

function selectLanguage(value: string) {
  emit("update:language", value);
  closeLanguagePicker();
}

function close() {
  emit("close");
}

async function openSystemExportLocation() {
  if (!props.systemExportPath.trim()) {
    return;
  }

  try {
    await revealItemInDir(props.systemExportPath);
  } catch (error) {
    console.error("Failed to open export location", error);
  }
}

const openSourceAcknowledgements: OpenSourceAcknowledgement[] = [
  { name: "Tauri", license: "Apache-2.0 OR MIT" },
  { name: "tauri-build", license: "Apache-2.0 OR MIT" },
  { name: "@tauri-apps/api", license: "Apache-2.0 OR MIT" },
  { name: "@tauri-apps/cli", license: "Apache-2.0 OR MIT" },
  { name: "@tauri-apps/plugin-dialog", license: "MIT OR Apache-2.0" },
  { name: "@tauri-apps/plugin-opener", license: "MIT OR Apache-2.0" },
  { name: "Vue", license: "MIT" },
  { name: "Pinia", license: "MIT" },
  { name: "Vite", license: "MIT" },
  { name: "Vitest", license: "MIT" },
  { name: "@vitejs/plugin-vue", license: "MIT" },
  { name: "Tailwind CSS", license: "MIT" },
  { name: "@tailwindcss/vite", license: "MIT" },
  { name: "TypeScript", license: "Apache-2.0" },
  { name: "vue-tsc", license: "MIT" },
  { name: "PostCSS", license: "MIT" },
  { name: "Autoprefixer", license: "MIT" },
  { name: "CodeMirror", license: "MIT" },
  { name: "@codemirror/state", license: "MIT" },
  { name: "@codemirror/view", license: "MIT" },
  { name: "@floating-ui/vue", license: "MIT" },
  { name: "@vueuse/core", license: "MIT" },
  { name: "lucide-vue-next", license: "ISC" },
  { name: "Zod", license: "MIT" },
  { name: "serde", license: "MIT OR Apache-2.0" },
  { name: "serde_json", license: "MIT OR Apache-2.0" },
  { name: "toml", license: "MIT OR Apache-2.0" },
  { name: "base64", license: "MIT OR Apache-2.0" },
  { name: "time", license: "MIT OR Apache-2.0" },
  { name: "reqwest", license: "MIT OR Apache-2.0" },
  { name: "zip", license: "MIT" },
  { name: "windows-sys", license: "MIT OR Apache-2.0" },
  { name: "electron-to-chromium", license: "ISC" },
  { name: "graceful-fs", license: "ISC" },
  { name: "minimatch", license: "ISC" },
  { name: "picocolors", license: "ISC" },
];

watch(
  () => props.open,
  (open) => {
    if (open) {
      activeSection.value = props.initialSection ?? "general";
      if (props.initialManualSectionId && MANUAL_SECTIONS.some((section) => section.id === props.initialManualSectionId)) {
        activeManualSectionId.value = props.initialManualSectionId;
      }
    } else {
      closeLanguagePicker();
    }
  },
  { immediate: true },
);

watch(
  () => props.initialSection,
  (section) => {
    if (props.open && section) {
      activeSection.value = section;
    }
  },
);

watch(
  () => props.initialManualSectionId,
  (sectionId) => {
    if (!props.open || !sectionId) {
      return;
    }

    if (MANUAL_SECTIONS.some((section) => section.id === sectionId)) {
      activeManualSectionId.value = sectionId;
    }
  },
  { immediate: true },
);

</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="actrl-settings-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, close)"
      @pointercancel="clearBackdropPointerStart"
    >
      <section class="actrl-settings-dialog actrl-surface-clip flex h-[min(700px,calc(100vh-36px))] w-full max-w-[1120px] border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_60px_rgba(31,24,18,0.18)]">
        <div class="flex min-h-0 flex-1">
          <aside class="actrl-settings-sidebar flex w-56 shrink-0 flex-col border-r border-[var(--line)] bg-[var(--pane-bg-strong)] p-4">
            <h2 class="actrl-settings-title mb-4 text-xl font-semibold text-[var(--ink)]">{{ t("设置") }}</h2>
            <label class="actrl-settings-search actrl-control-radius mb-3 flex items-center gap-2 border border-[var(--line)] bg-white/80 px-3 py-2 text-sm text-[var(--ink)]">
              <Search class="h-4 w-4 shrink-0 text-[var(--muted)]" :stroke-width="1.8" aria-hidden="true" />
              <input
                v-model="settingsSearchQuery"
                class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--muted)]"
                type="search"
                :placeholder="t('搜索设置')"
              />
            </label>

            <div class="actrl-settings-sidebar-scroll min-h-0 flex-1 overflow-y-auto">
              <div v-if="settingsSearchIsActive" class="grid gap-2">
                <button
                  v-for="result in settingsSearchResults"
                  :key="result.id"
                  class="actrl-settings-result-button actrl-control-radius grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border border-transparent px-3 py-2 text-left text-sm text-[var(--ink)] transition hover:border-[var(--line)] hover:bg-white/70"
                  type="button"
                  @click="selectSettingsSearchResult(result)"
                >
                  <span class="min-w-0">
                    <span class="block truncate font-semibold">{{ result.title }}</span>
                    <span class="mt-0.5 block truncate text-xs text-[var(--muted)]">{{ result.context }}</span>
                  </span>
                  <ChevronRight class="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" :stroke-width="1.9" aria-hidden="true" />
                </button>
                <div v-if="!settingsSearchResults.length" class="actrl-settings-empty-result border border-[var(--line)] bg-white/60 px-3 py-2 text-sm text-[var(--muted)]">
                  {{ t("无匹配结果") }}
                </div>
              </div>

              <nav v-else class="actrl-settings-nav grid gap-1">
                <button
                  v-for="section in sections"
                  :key="section.value"
                  class="actrl-settings-nav-button actrl-control-radius flex w-full px-3 py-2 text-left text-sm transition"
                  :class="
                    activeSection === section.value
                      ? 'bg-[rgba(28,22,14,0.08)] text-[var(--ink)]'
                      : 'text-[var(--muted)] hover:bg-white/60 hover:text-[var(--ink)]'
                  "
                  type="button"
                  @click="selectSettingsSection(section.value)"
                >
                  {{ section.label }}
                </button>
              </nav>
            </div>
          </aside>

          <div class="actrl-settings-main flex min-w-0 flex-1 flex-col">
            <header class="actrl-settings-header flex shrink-0 items-center justify-between gap-4 px-5 pb-4 pt-5">
              <h2 class="actrl-settings-page-title min-w-0 truncate text-xl font-semibold text-[var(--ink)]">{{ settingSectionLabel(activeSection) }}</h2>
              <div class="actrl-settings-page-tools flex shrink-0 items-center gap-2">
                <button
                  v-if="activeSection === 'manual'"
                  class="actrl-settings-tool-button actrl-control-radius inline-flex h-10 items-center gap-2 border border-[var(--line)] bg-white/80 px-3 text-sm text-[var(--ink)] transition hover:bg-white"
                  type="button"
                  @click="isManualOutlineOpen = !isManualOutlineOpen"
                >
                  <List class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
                  <span>{{ t("大纲") }}</span>
                  <PanelRightClose v-if="isManualOutlineOpen" class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
                  <PanelRightOpen v-else class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
                </button>
                <button
                  class="actrl-settings-close-button actrl-control-radius grid h-10 w-10 place-items-center border border-[var(--line)] bg-white/80 text-[var(--muted)] transition hover:bg-white hover:text-[var(--ink)]"
                  type="button"
                  @click="close"
                >
                  <X class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
                </button>
              </div>
            </header>

            <div
              class="actrl-settings-body min-w-0 flex-1 px-5 pb-5"
              :class="activeSection === 'manual' ? 'min-h-0 overflow-hidden' : 'overflow-y-auto'"
            >
            <section v-if="activeSection === 'general'" class="space-y-4">
              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("当前语言") }}</div>
                <button
                  class="flex w-full items-center justify-between gap-4 border border-[var(--line)] bg-white px-3 py-3 text-left transition hover:bg-black/5"
                  type="button"
                  @click="openLanguagePicker"
                >
                  <span class="min-w-0">
                    <span class="block text-sm font-semibold text-[var(--ink)]">{{ currentLanguageDisplayLabel }}</span>
                    <span v-if="currentLanguageNativeVisible" class="mt-0.5 block text-xs text-[var(--muted)]">{{ currentLanguageNativeLabel }}</span>
                  </span>
                  <ChevronRight class="h-4 w-4 shrink-0 text-[var(--muted)]" :stroke-width="1.8" aria-hidden="true" />
                </button>
                <div
                  v-if="isLanguagePickerOpen"
                  class="fixed inset-0 z-[96] flex items-center justify-center bg-[rgba(18,16,13,0.22)] px-4"
                >
                  <section class="actrl-surface-clip flex h-[min(520px,calc(100vh-72px))] w-full max-w-[460px] flex-col border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_60px_rgba(31,24,18,0.18)]">
                    <header class="flex h-14 shrink-0 items-center justify-between border-b border-[var(--line)] px-4">
                      <h3 class="text-base font-semibold text-[var(--ink)]">{{ t("选择语言") }}</h3>
                      <button
                        class="actrl-control-radius grid h-8 w-8 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
                        type="button"
                        @click="closeLanguagePicker"
                      >
                        <X class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
                      </button>
                    </header>
                    <div class="shrink-0 border-b border-[var(--line)] p-4">
                      <input
                        v-model="languageQuery"
                        class="w-full border border-[var(--line)] bg-white px-3 py-3 text-sm text-[var(--ink)] outline-none"
                        :placeholder="t('搜索语言')"
                      />
                    </div>
                    <div class="min-h-0 flex-1 overflow-y-auto p-2">
                      <button
                        v-for="option in languagePickerRows"
                        :key="option.value"
                        class="actrl-control-radius grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-4 px-3 py-3 text-left text-sm transition hover:bg-white/70"
                        :class="option.isActive ? 'bg-[rgba(209,138,68,0.12)] text-[var(--ink)]' : 'text-[var(--ink)]'"
                        type="button"
                        @click="selectLanguage(option.value)"
                      >
                        <span class="min-w-0 truncate font-semibold">{{ option.displayLabel }}</span>
                        <span class="min-w-0 truncate text-right text-[var(--muted)]">{{ option.nativeLabel }}</span>
                      </button>
                    </div>
                  </section>
                </div>
              </div>

              <div class="border border-[var(--line)] bg-white/70 p-4">
                <label class="flex items-center justify-between gap-4">
                  <span class="text-sm font-semibold text-[var(--ink)]">{{ t("快捷关闭窗口") }}</span>
                  <input
                    :checked="dialogQuickCloseEnabled"
                    type="checkbox"
                    class="h-4 w-4 accent-[var(--ink)]"
                    @change="emit('update:dialogQuickCloseEnabled', ($event.target as HTMLInputElement).checked)"
                  />
                </label>
              </div>

              <div class="border border-[var(--line)] bg-white/70 p-4">
                <label class="flex items-center justify-between gap-4">
                  <span class="text-sm font-semibold text-[var(--ink)]">{{ t("详情页大纲默认展开") }}</span>
                  <input
                    :checked="detailOutlineDefaultOpen"
                    type="checkbox"
                    class="h-4 w-4 accent-[var(--ink)]"
                    @change="emit('update:detailOutlineDefaultOpen', ($event.target as HTMLInputElement).checked)"
                  />
                </label>
              </div>

              <div class="border border-[var(--line)] bg-white/70 p-4">
                <label class="flex items-center justify-between gap-4">
                  <span class="text-sm font-semibold text-[var(--ink)]">{{ t("全局删除确认") }}</span>
                  <input
                    :checked="deleteConfirmEnabled"
                    type="checkbox"
                    class="h-4 w-4 accent-[var(--ink)]"
                    @change="emit('update:deleteConfirmEnabled', ($event.target as HTMLInputElement).checked)"
                  />
                </label>
              </div>

            </section>

            <section v-else-if="activeSection === 'manual'" class="h-full min-h-0">
              <ManualPanel :section-id="activeManualSectionId" :outline-open="isManualOutlineOpen" />
            </section>

            <section v-else-if="activeSection === 'appearance'" class="space-y-4">
              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="mb-3 flex items-center justify-between gap-3">
                  <div class="text-sm font-semibold text-[var(--ink)]">{{ t("界面方案") }}</div>
                  <button
                    class="inline-flex items-center gap-2 border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                    type="button"
                    :disabled="appearanceLoading"
                    @click="emit('importAppearancePack')"
                  >
                    <Download class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
                    <span>{{ t("导入") }}</span>
                  </button>
                </div>
                <div v-if="appearanceError" class="mb-3 break-all border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--danger,#b84c3d)]">
                  {{ appearanceError }}
                </div>
                <div class="divide-y divide-[var(--line)] border border-[var(--line)] bg-white/60">
                  <div
                    v-for="preset in appearanceBuiltinPresets"
                    :key="preset.id"
                    class="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                  >
                    <div class="min-w-0">
                      <div class="flex min-w-0 flex-wrap items-center gap-2">
                        <p class="min-w-0 truncate text-sm font-semibold text-[var(--ink)]">{{ preset.label }}</p>
                        <span class="shrink-0 border border-[var(--line)] bg-[rgba(28,22,14,0.04)] px-2 py-0.5 text-xs text-[var(--muted)]">
                          {{ t("内置") }}
                        </span>
                      </div>
                    </div>
                    <div class="flex flex-wrap gap-2 sm:justify-end">
                      <button
                        class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                        type="button"
                        @click="emit('setAppearanceBuiltinPreset', preset.id)"
                      >
                        {{ isBuiltinAppearanceCurrent(preset.id) ? t("当前") : t("启用") }}
                      </button>
                    </div>
                  </div>
                  <div
                    v-for="pack in appearanceInstalledPacks"
                    :key="pack.packId"
                    class="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                  >
                    <div class="min-w-0">
                      <div class="truncate text-sm font-semibold text-[var(--ink)]">{{ pack.name || pack.packId }}</div>
                      <div class="mt-1 flex flex-wrap gap-2 text-xs text-[var(--muted)]">
                        <span v-if="pack.version">{{ pack.version }}</span>
                        <span v-if="pack.author">{{ pack.author }}</span>
                        <span v-if="pack.diagnostics.length">{{ t("有问题") }}</span>
                      </div>
                      <div v-if="pack.presets?.length" class="mt-3 flex flex-wrap gap-2">
                        <button
                          v-for="preset in pack.presets"
                          :key="preset.id"
                          class="border px-3 py-1.5 text-xs transition"
                          :class="
                            isPackPresetCurrent(pack.packId, preset.id)
                              ? 'border-[var(--ink)] bg-[var(--ink)] text-white'
                              : 'border-[var(--line)] bg-white text-[var(--ink)] hover:bg-black/5'
                          "
                          type="button"
                          @click="enablePackPreset(pack.packId, preset.id)"
                        >
                          {{ preset.name || preset.id }}
                        </button>
                      </div>
                    </div>
                    <div class="flex flex-wrap gap-2 md:justify-end">
                      <button
                        class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                        type="button"
                        @click="pack.presets?.length ? enablePackPreset(pack.packId, pack.defaultPresetId || pack.presets[0]?.id || '') : emit('setAppearancePack', pack.packId)"
                      >
                        {{ appearanceSettings.activePackId === pack.packId ? t("当前") : t("启用") }}
                      </button>
                      <button
                        class="grid h-9 w-9 place-items-center border border-[var(--line)] bg-white text-[var(--ink)] transition hover:bg-black/5"
                        type="button"
                        @click="emit('removeAppearancePack', pack.packId)"
                      >
                        <Trash2 class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("本地调整") }}</div>
                <div class="grid gap-5">
                  <label class="grid gap-2 text-sm text-[var(--muted)]">
                    <span>{{ t("密度") }}</span>
                    <input
                      class="w-full accent-[var(--ink)]"
                      type="range"
                      min="0"
                      max="2"
                      step="1"
                      :value="densitySliderIndex"
                      @input="emitDensitySliderInput"
                    />
                    <div class="relative h-3">
                      <div class="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-[var(--line)]"></div>
                      <span
                        v-for="(mark, index) in densityMarks"
                        :key="mark.value"
                        class="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-[var(--muted)]"
                        :style="{ left: markPosition(index, densityMarks.length) }"
                      ></span>
                    </div>
                    <div class="relative h-5 text-xs text-[var(--muted)]">
                      <span
                        v-for="(mark, index) in densityMarks"
                        :key="mark.value"
                        class="absolute top-0 whitespace-nowrap"
                        :class="markLabelClass(index, densityMarks.length)"
                        :style="{ left: markPosition(index, densityMarks.length) }"
                      >
                        {{ mark.label }}
                      </span>
                    </div>
                  </label>
                  <label class="grid gap-2 text-sm text-[var(--muted)]">
                    <span>{{ t("字号") }}</span>
                    <input
                      class="w-full accent-[var(--ink)]"
                      type="range"
                      min="0"
                      max="10"
                      step="1"
                      :value="fontScaleSliderIndex"
                      @input="emitFontScaleSliderInput"
                    />
                    <div class="relative h-3">
                      <div class="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-[var(--line)]"></div>
                      <span
                        v-for="(mark, index) in fontScaleValues"
                        :key="mark"
                        class="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-[var(--muted)]"
                        :style="{ left: markPosition(index, fontScaleValues.length) }"
                      ></span>
                    </div>
                    <div class="relative h-7 text-[var(--muted)]">
                      <span
                        class="absolute top-0 whitespace-nowrap"
                        :style="{ left: markPosition(0, fontScaleValues.length), ...fontScalePreviewStyle(fontScaleValues[0]) }"
                      >
                        {{ t("小") }}
                      </span>
                      <span
                        class="absolute top-0 -translate-x-1/2 whitespace-nowrap text-center"
                        :style="{ left: markPosition(5, fontScaleValues.length), ...fontScalePreviewStyle(fontScaleValues[5]) }"
                      >
                        {{ t("默认") }}
                      </span>
                      <span
                        class="absolute top-0 -translate-x-full whitespace-nowrap text-right"
                        :style="{ left: markPosition(fontScaleValues.length - 1, fontScaleValues.length), ...fontScalePreviewStyle(fontScaleValues[fontScaleValues.length - 1]) }"
                      >
                        {{ t("大") }}
                      </span>
                    </div>
                  </label>
                  <label class="grid gap-2 text-sm text-[var(--muted)]">
                    <span>{{ t("圆角") }}</span>
                    <input
                      class="w-full accent-[var(--ink)]"
                      type="range"
                      min="0"
                      :max="radiusScaleValues.length - 1"
                      step="1"
                      :value="radiusScaleSliderIndex"
                      @input="emitRadiusScaleSliderInput"
                    />
                    <div class="relative h-3">
                      <div class="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-[var(--line)]"></div>
                      <span
                        v-for="(mark, index) in radiusScaleMarks"
                        :key="mark"
                        class="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-[var(--muted)]"
                        :style="{ left: markPosition(index, radiusScaleMarks.length) }"
                      ></span>
                    </div>
                    <div class="relative h-5 text-xs text-[var(--muted)]">
                      <span
                        v-for="(mark, index) in radiusScaleMarks"
                        :key="mark"
                        class="absolute top-0 whitespace-nowrap"
                        :class="markLabelClass(index, radiusScaleMarks.length)"
                        :style="{ left: markPosition(index, radiusScaleMarks.length) }"
                      >
                        {{ radiusScaleMarkLabel(mark) }}
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </section>

            <section v-else-if="activeSection === 'icons'" class="space-y-4">
              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="mb-3 flex items-center justify-between gap-3">
                  <div class="text-sm font-semibold text-[var(--ink)]">{{ t("常用颜色") }}</div>
                  <button
                    class="actrl-control-radius flex shrink-0 items-center gap-2 border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                    type="button"
                    @click="openAddFavoriteColorDialog"
                  >
                    <Plus class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
                    <span>{{ t("新增自选颜色") }}</span>
                  </button>
                </div>
                <div class="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-2">
                  <div
                    v-for="(color, index) in normalizedFavoriteColors"
                    :key="`${color}-${index}`"
                    class="flex items-center gap-2 border border-[var(--line)] bg-white px-2 py-2 text-sm text-[var(--ink)]"
                  >
                    <button
                      class="actrl-control-radius grid h-8 w-8 shrink-0 place-items-center border border-[var(--line)] bg-white"
                      type="button"
                      :aria-label="t('编辑颜色')"
                      @click="openEditFavoriteColorDialog(index)"
                    >
                      <span class="actrl-control-radius h-5 w-5 border border-black/10" :style="{ background: color }"></span>
                    </button>
                    <span class="min-w-0 flex-1 truncate font-mono text-xs">{{ color }}</span>
                    <button
                      class="grid h-7 w-7 shrink-0 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-35"
                      type="button"
                      :disabled="index === 0"
                      :aria-label="t('上移')"
                      @click="moveFavoriteColor(index, -1)"
                    >
                      <ArrowUp class="h-3.5 w-3.5" :stroke-width="1.8" aria-hidden="true" />
                    </button>
                    <button
                      class="grid h-7 w-7 shrink-0 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-35"
                      type="button"
                      :disabled="index >= normalizedFavoriteColors.length - 1"
                      :aria-label="t('下移')"
                      @click="moveFavoriteColor(index, 1)"
                    >
                      <ArrowDown class="h-3.5 w-3.5" :stroke-width="1.8" aria-hidden="true" />
                    </button>
                    <button
                      class="grid h-7 w-7 shrink-0 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
                      type="button"
                      :aria-label="t('移除')"
                      @click="removeFavoriteColor(index)"
                    >
                      <Trash2 class="h-3.5 w-3.5" :stroke-width="1.8" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("常用图标") }}</div>
                <div class="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2">
                  <div
                    v-for="(iconName, index) in normalizedFavoriteIcons"
                    :key="iconName"
                    class="flex items-center gap-2 border border-[var(--line)] bg-white px-2 py-2 text-sm text-[var(--ink)]"
                  >
                    <EntityIcon :name="iconName" class="h-4 w-4 shrink-0 text-[var(--accent)]" />
                    <span class="min-w-0 flex-1 truncate">{{ iconName }}</span>
                    <button
                      class="grid h-7 w-7 shrink-0 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-35"
                      type="button"
                      :disabled="index === 0"
                      :aria-label="t('上移')"
                      @click="moveFavoriteIcon(iconName, -1)"
                    >
                      <ArrowUp class="h-3.5 w-3.5" :stroke-width="1.8" aria-hidden="true" />
                    </button>
                    <button
                      class="grid h-7 w-7 shrink-0 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-35"
                      type="button"
                      :disabled="index >= normalizedFavoriteIcons.length - 1"
                      :aria-label="t('下移')"
                      @click="moveFavoriteIcon(iconName, 1)"
                    >
                      <ArrowDown class="h-3.5 w-3.5" :stroke-width="1.8" aria-hidden="true" />
                    </button>
                    <button
                      class="grid h-7 w-7 shrink-0 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
                      type="button"
                      :aria-label="t('移除')"
                      @click="removeFavoriteIcon(iconName)"
                    >
                      <Trash2 class="h-3.5 w-3.5" :stroke-width="1.8" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="mb-3 flex items-center justify-between gap-3">
                  <div class="text-sm font-semibold text-[var(--ink)]">{{ t("Lucide 图标") }}</div>
                  <input
                    v-model="iconQuery"
                    class="w-64 max-w-full border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                    :placeholder="t('搜索图标')"
                  />
                </div>
                <div class="grid max-h-[360px] grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2 overflow-y-auto pr-1">
                  <button
                    v-for="option in filteredLucideIcons"
                    :key="option.name"
                    class="flex min-w-0 items-center gap-2 border px-2 py-2 text-left text-sm transition"
                    :class="
                      favoriteIconSet.has(option.name)
                        ? 'border-[var(--ink)] bg-[rgba(28,22,14,0.08)] text-[var(--ink)]'
                        : 'border-[var(--line)] bg-white text-[var(--ink)] hover:bg-black/5'
                    "
                    type="button"
                    @click="toggleFavoriteIcon(option.name)"
                  >
                    <EntityIcon :name="option.name" class="h-4 w-4 shrink-0 text-[var(--accent)]" />
                    <span class="min-w-0 truncate">{{ option.name }}</span>
                  </button>
                </div>
              </div>
            </section>

            <section v-else-if="activeSection === 'presets'" class="space-y-4">
              <div class="flex justify-end">
                <button
                  class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                  type="button"
                  @click="emit('createPreset')"
                >
                  {{ t("新建预案") }}
                </button>
              </div>

              <div class="divide-y divide-[var(--line)] border border-[var(--line)] bg-white/70">
                <div
                  v-for="preset in presetList"
                  :key="preset.id"
                  class="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                >
                  <div class="min-w-0">
                    <div class="flex min-w-0 flex-wrap items-center gap-2">
                      <p class="min-w-0 truncate text-sm font-semibold text-[var(--ink)]">{{ knownLabel(preset.name) }}</p>
                      <span
                        v-if="preset.builtin"
                        class="shrink-0 border border-[var(--line)] bg-[rgba(28,22,14,0.04)] px-2 py-0.5 text-xs text-[var(--muted)]"
                      >
                        {{ t("内置") }}
                      </span>
                      <span
                        v-if="preset.id === defaultPresetId"
                        class="shrink-0 border border-[var(--line)] bg-[rgba(28,22,14,0.04)] px-2 py-0.5 text-xs text-[var(--muted)]"
                      >
                        {{ t("默认") }}
                      </span>
                    </div>
                  </div>
                  <div class="flex flex-wrap gap-2 sm:justify-end">
                    <button
                      class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                      type="button"
                      :disabled="preset.id === defaultPresetId"
                      @click="emit('setDefaultPreset', preset.id)"
                    >
                      {{ t("设为默认") }}
                    </button>
                    <button
                      class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                      type="button"
                      @click="emit('copyPreset', preset)"
                    >
                      {{ t("复制") }}
                    </button>
                    <button
                      v-if="!preset.builtin"
                      class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                      type="button"
                      @click="emit('editPreset', preset)"
                    >
                      {{ t("编辑") }}
                    </button>
                    <button
                      v-if="!preset.builtin"
                      class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                      type="button"
                      @click="emit('deletePreset', preset.id)"
                    >
                      {{ t("删除") }}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <section v-else-if="activeSection === 'storage'" class="space-y-4">
              <div class="grid gap-3 sm:grid-cols-2">
                <div class="border border-[var(--line)] bg-white/70 p-4">
                  <div class="text-sm font-semibold text-[var(--ink)]">{{ t("主页") }}</div>
                  <div class="mt-3 text-2xl font-semibold text-[var(--ink)]">{{ homeStorageLabel }}</div>
                </div>
                <div class="border border-[var(--line)] bg-white/70 p-4">
                  <div class="text-sm font-semibold text-[var(--ink)]">{{ t("回收站") }}</div>
                  <div class="mt-3 text-2xl font-semibold text-[var(--ink)]">{{ trashStorageLabel }}</div>
                </div>
              </div>
              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="flex items-center justify-between gap-3">
                  <div class="text-sm font-semibold text-[var(--ink)]">{{ t("默认导出位置") }}</div>
                  <span
                    v-if="usesSoftwareDefaultExportDirectory"
                    class="shrink-0 border border-[var(--line)] bg-[rgba(28,22,14,0.04)] px-2 py-1 text-xs text-[var(--muted)]"
                  >
                    {{ t("软件默认") }}
                  </span>
                </div>
                <div class="mt-3 break-all border border-[var(--line)] bg-[rgba(28,22,14,0.04)] px-3 py-3 text-sm text-[var(--ink)]">
                  {{ exportDirectory }}
                </div>
                <div class="mt-3 flex flex-wrap gap-2">
                  <button
                    class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                    type="button"
                    @click="emit('changeExportDirectory')"
                  >
                    {{ t("浏览...") }}
                  </button>
                  <button
                    class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                    type="button"
                    :disabled="usesSoftwareDefaultExportDirectory"
                    @click="emit('resetExportDirectory')"
                  >
                    {{ t("恢复软件默认") }}
                  </button>
                </div>
              </div>
              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="text-sm font-semibold text-[var(--ink)]">{{ t("系统级导出") }}</div>
                  <label class="flex items-center gap-2 text-sm text-[var(--ink)]">
                    <input
                      :checked="systemExportIncludeTrash"
                      type="checkbox"
                      class="h-4 w-4 accent-[var(--ink)]"
                      :disabled="systemExportRunning"
                      @change="emit('update:systemExportIncludeTrash', ($event.target as HTMLInputElement).checked)"
                    />
                    <span>{{ t("包含回收站") }}</span>
                  </label>
                </div>
                <div class="mt-3 flex flex-wrap gap-2">
                  <button
                    class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                    type="button"
                    :disabled="systemExportRunning"
                    @click="emit('exportSystemPackage')"
                  >
                    {{ t("导出 .actrl") }}
                  </button>
                  <button
                    class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                    type="button"
                    :disabled="systemExportRunning"
                    @click="emit('exportSystemReadable')"
                  >
                    {{ t("导出可读归档") }}
                  </button>
                </div>
                <div v-if="systemExportRunning || systemExportStatus" class="mt-3 space-y-2">
                  <div v-if="systemExportRunning" class="h-1.5 overflow-hidden bg-[rgba(28,22,14,0.08)]">
                    <div
                      class="h-full bg-[var(--ink)] transition-[width]"
                      :style="{ width: `${systemExportProgress}%` }"
                    ></div>
                  </div>
                  <div v-if="systemExportStatus" class="break-all text-xs text-[var(--muted)]">
                    {{ systemExportStatus }}
                  </div>
                  <button
                    v-if="!systemExportRunning && systemExportPath"
                    class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                    type="button"
                    @click="openSystemExportLocation"
                  >
                    {{ t("打开文件夹位置") }}
                  </button>
                </div>
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                  type="button"
                  :disabled="!hasTrashItems"
                  @click="emit('restoreTrash')"
                >
                  {{ t("全部恢复") }}
                </button>
                <button
                  class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white transition disabled:cursor-not-allowed disabled:opacity-40"
                  type="button"
                  :disabled="!hasTrashItems"
                  @click="emit('emptyTrash')"
                >
                  {{ t("立刻清空回收站释放空间") }}
                </button>
              </div>
            </section>

            <section v-else-if="activeSection === 'trash'" class="space-y-4">
              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("自动删除时间") }}</div>
                <div class="flex flex-wrap gap-2">
                  <button
                    v-for="option in trashAutoDeleteOptions"
                    :key="option.value"
                    class="border px-3 py-2 text-sm transition"
                    :class="
                      trashAutoDeleteDays === option.value
                        ? 'border-[var(--ink)] bg-[var(--ink)] text-white'
                        : 'border-[var(--line)] bg-white text-[var(--ink)] hover:bg-black/5'
                    "
                    type="button"
                    @click="emit('update:trashAutoDeleteDays', option.value)"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                  type="button"
                  :disabled="!hasTrashItems"
                  @click="emit('restoreTrash')"
                >
                  {{ t("全部恢复") }}
                </button>
                <button
                  class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white transition disabled:cursor-not-allowed disabled:opacity-40"
                  type="button"
                  :disabled="!hasTrashItems"
                  @click="emit('emptyTrash')"
                >
                  {{ t("立刻清空回收站释放空间") }}
                </button>
              </div>
            </section>

            <section v-else class="space-y-4">
              <div class="border border-[var(--line)] bg-white/70 p-4">
                <div class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("开源项目") }}</div>
                <div class="divide-y divide-[var(--line)] border border-[var(--line)] bg-white/60">
                  <div
                    v-for="item in openSourceAcknowledgements"
                    :key="item.name"
                    class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-sm"
                  >
                    <span class="min-w-0 truncate text-[var(--ink)]">{{ item.name }}</span>
                    <span class="shrink-0 text-xs text-[var(--muted)]">{{ item.license }}</span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
        </div>
      </section>

      <ColorValueDialog
        :open="isColorDialogOpen"
        :title="colorDialogTitle"
        :initial-color="colorDialogInitialColor"
        :unavailable-colors="colorDialogUnavailableColors"
        @close="closeFavoriteColorDialog"
        @save="saveFavoriteColorDialog"
      />
    </div>
  </Teleport>
</template>

<style>
html[data-appearance-preset="hardYellow"] .actrl-settings-backdrop {
  background: rgba(15, 23, 42, 0.30);
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog {
  overflow: hidden;
  max-width: 1040px;
  min-height: min(620px, calc(100vh - 36px));
  border: 2px solid #0f172a;
  border-radius: 30px;
  background:
    radial-gradient(circle at 18% 14%, rgba(250, 204, 21, 0.12), transparent 28%),
    #fff8dc;
  box-shadow: 8px 8px 0 rgba(15, 23, 42, 0.18);
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-sidebar {
  width: 240px;
  border-right: 2px solid #0f172a;
  background: #f6cf53;
  padding: 20px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-title,
html[data-appearance-preset="hardYellow"] .actrl-settings-page-title {
  color: #0f172a;
  font-size: 1.875rem;
  line-height: 2.25rem;
  font-weight: 900;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-search {
  height: 48px;
  gap: 12px;
  margin-top: 1.5rem;
  margin-bottom: 1.25rem;
  border: 2px solid #020617;
  border-radius: 18px;
  background: #fffdf2 !important;
  padding: 0 14px;
  color: #020617;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-search input {
  color: #020617;
  font-weight: 800;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-search input::placeholder {
  color: #64748b;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-sidebar-scroll {
  padding-right: 6px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-sidebar-scroll::-webkit-scrollbar,
html[data-appearance-preset="hardYellow"] .actrl-settings-body::-webkit-scrollbar,
html[data-appearance-preset="hardYellow"] .manual-panel-content::-webkit-scrollbar,
html[data-appearance-preset="hardYellow"] .manual-panel-outline::-webkit-scrollbar {
  width: 8px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-sidebar-scroll::-webkit-scrollbar-thumb,
html[data-appearance-preset="hardYellow"] .actrl-settings-body::-webkit-scrollbar-thumb,
html[data-appearance-preset="hardYellow"] .manual-panel-content::-webkit-scrollbar-thumb,
html[data-appearance-preset="hardYellow"] .manual-panel-outline::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.22);
}

html[data-appearance-preset="hardYellow"] .actrl-settings-nav {
  gap: 12px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-nav-button,
html[data-appearance-preset="hardYellow"] .actrl-settings-result-button,
html[data-appearance-preset="hardYellow"] .actrl-settings-empty-result {
  min-height: 48px;
  border: 2px solid #020617;
  border-radius: 18px;
  background: #fff1ad !important;
  color: #020617 !important;
  font-size: 0.875rem;
  font-weight: 900;
  transition:
    transform 140ms ease,
    background-color 140ms ease;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-nav-button {
  align-items: center;
  padding: 12px 16px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-result-button {
  grid-template-columns: minmax(0, 1fr) auto;
  padding: 10px 12px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-nav-button:hover,
html[data-appearance-preset="hardYellow"] .actrl-settings-result-button:hover {
  transform: translateY(-1px);
  background: #fffdf2 !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-nav-button.bg-\[rgba\(28\,22\,14\,0\.08\)\],
html[data-appearance-preset="hardYellow"] .actrl-settings-nav-button[class*="bg-[rgba(28,22,14,0.08)]"] {
  background: #fffdf2 !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-result-button span,
html[data-appearance-preset="hardYellow"] .actrl-settings-result-button svg,
html[data-appearance-preset="hardYellow"] .actrl-settings-nav-button span {
  color: #020617;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-main {
  background: #fff8dc;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-header {
  padding: 28px 28px 20px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-page-tools {
  gap: 12px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-tool-button,
html[data-appearance-preset="hardYellow"] .actrl-settings-close-button {
  height: 48px;
  border: 2px solid #0f172a;
  border-radius: 16px;
  background: #fffdf2 !important;
  color: #0f172a !important;
  font-size: 0.875rem;
  font-weight: 900;
  box-shadow: 8px 8px 0 rgba(15, 23, 42, 0.18);
  transition:
    transform 140ms ease,
    background-color 140ms ease,
    color 140ms ease;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-close-button {
  width: 48px;
  min-width: 48px;
  padding: 0;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-tool-button:hover,
html[data-appearance-preset="hardYellow"] .actrl-settings-close-button:hover {
  transform: translateY(-1px);
  background: #fff1ad !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-close-button:hover {
  background: #ef4444 !important;
  color: #ffffff !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body {
  padding: 0 28px 28px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body > section {
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body > section > .border,
html[data-appearance-preset="hardYellow"] .actrl-settings-body > section > .divide-y,
html[data-appearance-preset="hardYellow"] .actrl-settings-body > section > .grid > .border {
  border: 2px solid #0f172a !important;
  border-radius: 22px;
  background: #fffdf2 !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body .border {
  border-color: #0f172a !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body button {
  border: 2px solid #0f172a !important;
  border-radius: 14px;
  background: #fffdf2 !important;
  color: #0f172a !important;
  font-weight: 900;
  transition:
    transform 140ms ease,
    background-color 140ms ease,
    color 140ms ease;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body button:hover:not(:disabled) {
  transform: translateY(-1px);
  background: #fff1ad !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body button[class*="bg-[var(--ink)]"] {
  background: #0f172a !important;
  color: #ffffff !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body input[type="checkbox"] {
  width: 1.125rem;
  height: 1.125rem;
  accent-color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body input[type="range"] {
  accent-color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body input[type="text"],
html[data-appearance-preset="hardYellow"] .actrl-settings-body input[type="search"],
html[data-appearance-preset="hardYellow"] .actrl-settings-body input:not([type]) {
  border: 2px solid #0f172a;
  border-radius: 14px;
  background: #fffdf2;
  color: #0f172a;
  font-weight: 700;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body p,
html[data-appearance-preset="hardYellow"] .actrl-settings-body span,
html[data-appearance-preset="hardYellow"] .actrl-settings-body label,
html[data-appearance-preset="hardYellow"] .actrl-settings-body div {
  color: inherit;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body [class*="text-[var(--muted)]"] {
  color: #475569 !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body [class*="text-[var(--ink)]"] {
  color: #0f172a !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body [class*="divide-y"] > * + * {
  border-top-color: #0f172a !important;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body .h-1\.5 {
  height: 0.5rem;
  border: 2px solid #0f172a;
  border-radius: 999px;
  background: #fff1ad;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-body .h-1\.5 > div {
  border-radius: 999px;
  background: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-panel-layout {
  gap: 0;
  transition:
    grid-template-columns 280ms ease,
    gap 280ms ease;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-panel-layout-outline-open {
  grid-template-columns: minmax(0, 1fr) 190px;
  gap: 18px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-panel-content {
  border: 2px solid #0f172a;
  border-radius: 24px;
  background: #fffdf2;
  padding: 20px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-panel-outline {
  border: 2px solid #0f172a;
  border-radius: 22px;
  background: #fff1ad;
  padding: 12px;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-section-header {
  border-bottom: 2px solid #0f172a;
  padding-bottom: 1rem;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-section-header h3,
html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-article h4,
html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-step-title {
  color: #0f172a;
  font-weight: 900;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-article,
html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-step,
html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-image-frame {
  border: 2px solid #0f172a;
  border-radius: 18px;
  background: #fffdf2;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-step {
  grid-template-columns: 2.5rem minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-step-index {
  display: grid;
  width: 2.5rem;
  height: 2.5rem;
  place-items: center;
  border: 2px solid #0f172a;
  border-radius: 12px;
  background: #fff1ad;
  color: #0f172a;
  font-weight: 900;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-step-text {
  color: #475569;
  font-weight: 600;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-outline-list {
  gap: 0.5rem;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-outline-item {
  border: 2px solid transparent;
  border-radius: 16px;
  color: #0f172a;
  font-weight: 900;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-outline-item:hover,
html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-outline-item-active {
  border-color: #0f172a;
  background: #fffdf2;
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-settings-dialog .manual-outline-count {
  color: #475569;
  font-weight: 900;
}

@media (max-width: 760px) {
  html[data-appearance-preset="hardYellow"] .actrl-settings-dialog {
    border-radius: 22px;
  }

  html[data-appearance-preset="hardYellow"] .actrl-settings-sidebar {
    width: 200px;
    padding: 16px;
  }

  html[data-appearance-preset="hardYellow"] .actrl-settings-title,
  html[data-appearance-preset="hardYellow"] .actrl-settings-page-title {
    font-size: 1.5rem;
    line-height: 2rem;
  }
}
</style>
