import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import {
  BUILTIN_APPEARANCE_PRESET_OPTIONS,
  DEFAULT_APPEARANCE_SETTINGS,
  appearanceToCssVariables,
  normalizeAppearanceSettings,
  normalizeAppearanceInput,
  normalizePresetList,
  normalizeUiPack,
  resolveAppearance,
  type AppearanceSettings,
  type InstalledUiPackSummary,
  type ResolvedAppearanceTheme,
  type UiPackDiagnostic,
  type UiPackPresetSummary,
} from "../lib/uiPack";
import {
  getUiPackAssetUrl,
  importUiPack,
  listUiPacks,
  readUiPackFile,
  removeUiPack,
  type InstalledUiPackRecord,
} from "../lib/uiPack/backend";

export type AppearancePackView = InstalledUiPackRecord & {
  diagnostics: UiPackDiagnostic[];
  defaultPresetId?: string;
  presets?: UiPackPresetSummary[];
  previewUrl: string;
};

function cloneSettings(settings: AppearanceSettings): AppearanceSettings {
  return {
    builtinPresetId: settings.builtinPresetId,
    activePackId: settings.activePackId,
    activePackPresetId: settings.activePackPresetId,
    userOverrides: { ...settings.userOverrides },
  };
}

function applyCssVariables(theme: ResolvedAppearanceTheme) {
  if (typeof document === "undefined") {
    return;
  }

  const root = document.documentElement;
  const variables = appearanceToCssVariables(theme);
  for (const [name, value] of Object.entries(variables)) {
    root.style.setProperty(name, value);
  }

  root.dataset.appearancePreset = theme.source.activePackPresetId;
  root.dataset.appearancePack = theme.source.activePackId;
  root.dataset.appearanceDensity = theme.density;
}

export const useAppearanceStore = defineStore("appearance", () => {
  const settings = ref<AppearanceSettings>(cloneSettings(DEFAULT_APPEARANCE_SETTINGS));
  const installedPacks = ref<AppearancePackView[]>([]);
  const diagnostics = ref<UiPackDiagnostic[]>([]);
  const loading = ref(false);
  const operationError = ref("");

  const installedPackInputs = computed<InstalledUiPackSummary[]>(() => installedPacks.value);
  const resolved = computed(() => resolveAppearance({
    settings: settings.value,
    installedPacks: installedPackInputs.value,
  }));
  const resolvedTheme = computed(() => resolved.value.theme);
  const builtinPresetOptions = computed(() => BUILTIN_APPEARANCE_PRESET_OPTIONS);

  function setSettings(value: unknown) {
    const normalized = normalizeAppearanceSettings(value).settings;
    settings.value = cloneSettings(normalized);
    applyCssVariables(resolvedTheme.value);
  }

  function exportSettings() {
    return cloneSettings(settings.value);
  }

  function setBuiltinPreset(id: string) {
    setSettings({
      ...settings.value,
      builtinPresetId: id,
      activePackId: "",
      activePackPresetId: "",
    });
  }

  function setActivePack(packId: string) {
    const nextPackId = packId.trim();
    const pack = installedPacks.value.find((item) => item.packId === nextPackId || item.id === nextPackId);
    setSettings({
      ...settings.value,
      activePackId: nextPackId,
      activePackPresetId: pack?.defaultPresetId ?? pack?.presets?.[0]?.id ?? pack?.presetId ?? "",
    });
  }

  function setPackPreset(presetId: string) {
    setSettings({
      ...settings.value,
      activePackPresetId: presetId.trim(),
    });
  }

  function disablePack() {
    setSettings({
      ...settings.value,
      activePackId: "",
      activePackPresetId: "",
    });
  }

  function setDensity(density: string) {
    setSettings({
      ...settings.value,
      userOverrides: {
        ...settings.value.userOverrides,
        density,
      },
    });
  }

  function setFontScale(fontScale: number) {
    setSettings({
      ...settings.value,
      userOverrides: {
        ...settings.value.userOverrides,
        fontScale,
      },
    });
  }

  function setRadiusScale(radiusScale: number) {
    setSettings({
      ...settings.value,
      userOverrides: {
        ...settings.value.userOverrides,
        radiusScale,
      },
    });
  }

  async function hydrateInstalledPacks() {
    loading.value = true;
    operationError.value = "";
    try {
      const summaries = await listUiPacks();
      const views = await Promise.all(summaries.map(async (summary): Promise<AppearancePackView> => {
        let appearance: InstalledUiPackSummary["appearance"];
        let presetId: InstalledUiPackSummary["presetId"];
        let defaultPresetId: InstalledUiPackSummary["defaultPresetId"];
        let presets: UiPackPresetSummary[] = [];
        let packDiagnostics: UiPackDiagnostic[] = [];

        try {
          const manifestFile = await readUiPackFile(summary.packId, "manifest.json");
          const parsed = normalizeUiPack(JSON.parse(manifestFile.content));
          let resolvedPackAppearance = parsed.appearance;
          presetId = parsed.manifest?.preset;
          defaultPresetId = parsed.manifest?.defaultPresetId;
          presets = parsed.presets;
          packDiagnostics = parsed.diagnostics;
          for (const fileName of ["tokens.json", "surfaces.json", "components.json", "states.json", "motion.json", "patterns.json", "presets.json"] as const) {
            let fileContent = "";
            try {
              const file = await readUiPackFile(summary.packId, fileName);
              fileContent = file.content;
            } catch {
              continue;
            }

            let value: unknown;
            try {
              value = JSON.parse(fileContent);
            } catch (error) {
              packDiagnostics.push({
                path: fileName,
                code: "invalid_json",
                message: error instanceof Error ? error.message : String(error),
                severity: "warning",
                file: fileName,
              });
              continue;
            }

            if (fileName === "tokens.json") {
              resolvedPackAppearance = normalizeAppearanceInput(value, resolvedPackAppearance, fileName, packDiagnostics, true);
            } else if (fileName === "presets.json") {
              presets = normalizePresetList(value, fileName, packDiagnostics);
              if (typeof value === "object" && value !== null && "defaultPresetId" in value && typeof value.defaultPresetId === "string") {
                defaultPresetId = value.defaultPresetId;
              }
            } else {
              const sectionName = fileName.replace(".json", "");
              resolvedPackAppearance = normalizeAppearanceInput({ [sectionName]: value }, resolvedPackAppearance, fileName, packDiagnostics, true);
            }
          }
          if (!defaultPresetId && presets.length) {
            defaultPresetId = presets[0].id;
          }
          appearance = resolvedPackAppearance;
        } catch (error) {
          packDiagnostics = [{
            path: "manifest.json",
            code: "read_failed",
            message: error instanceof Error ? error.message : String(error),
            severity: "error",
          }];
        }

        let previewUrl = "";
        if (summary.preview) {
          try {
            previewUrl = (await getUiPackAssetUrl(summary.packId, summary.preview)).url;
          } catch {
            previewUrl = "";
          }
        }

        return {
          ...summary,
          appearance,
          presetId: presetId ?? summary.presetId ?? "",
          defaultPresetId: defaultPresetId ?? summary.defaultPresetId ?? "",
          presets,
          diagnostics: packDiagnostics,
          previewUrl,
        };
      }));

      installedPacks.value = views;
      diagnostics.value = views.flatMap((pack) => pack.diagnostics);
    } catch (error) {
      operationError.value = error instanceof Error ? error.message : String(error);
    } finally {
      loading.value = false;
      applyCssVariables(resolvedTheme.value);
    }
  }

  async function chooseAndImportPack() {
    operationError.value = "";
    try {
      const selected = await openDialog({
        multiple: false,
        filters: [{ name: "A-Ctrl UI", extensions: ["actrl-ui"] }],
      });
      if (typeof selected !== "string") {
        return;
      }

      const result = await importUiPack(selected);
      await hydrateInstalledPacks();
      setActivePack(result.summary.packId);
    } catch (error) {
      operationError.value = error instanceof Error ? error.message : String(error);
    }
  }

  async function removePack(packId: string) {
    operationError.value = "";
    try {
      await removeUiPack(packId);
      if (settings.value.activePackId === packId) {
        disablePack();
      }
      await hydrateInstalledPacks();
    } catch (error) {
      operationError.value = error instanceof Error ? error.message : String(error);
    }
  }

  return {
    settings,
    installedPacks,
    diagnostics,
    loading,
    operationError,
    resolvedTheme,
    builtinPresetOptions,
    setSettings,
    exportSettings,
    setBuiltinPreset,
    setActivePack,
    disablePack,
    setDensity,
    setFontScale,
    setRadiusScale,
    setPackPreset,
    hydrateInstalledPacks,
    chooseAndImportPack,
    removePack,
  };
});
