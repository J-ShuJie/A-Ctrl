import { invoke } from "@tauri-apps/api/core";
import type { InstalledUiPackSummary } from "./index";

export interface UiPackFileResult {
  content: string;
}

export interface UiPackAssetUrlResult {
  url: string;
}

interface BackendInstalledUiPackSummary {
  packId: string;
  schemaVersion: number;
  name: string;
  version: string;
  author: string;
  preview: string;
  defaultPresetId: string;
  preset: string;
  compatibilityAppearanceSpec: string;
  installedAt: string;
  directoryName: string;
}

interface BackendUiPackInstallResult {
  summary: BackendInstalledUiPackSummary;
}

export type InstalledUiPackRecord = InstalledUiPackSummary & {
  packId: string;
  schemaVersion: number;
  directoryName: string;
  author: string;
  preview: string;
  defaultPresetId: string;
  presetId: string;
  compatibilityAppearanceSpec: string;
  installedAt: string;
};

function toInstalledUiPackRecord(summary: BackendInstalledUiPackSummary): InstalledUiPackRecord {
  return {
    id: summary.packId,
    packId: summary.packId,
    schemaVersion: summary.schemaVersion,
    name: summary.name,
    version: summary.version,
    author: summary.author,
    preview: summary.preview,
    defaultPresetId: summary.defaultPresetId,
    presetId: summary.preset,
    compatibilityAppearanceSpec: summary.compatibilityAppearanceSpec,
    installedAt: summary.installedAt,
    directoryName: summary.directoryName,
  };
}

export async function importUiPack(packagePath: string) {
  const result = await invoke<BackendUiPackInstallResult>("import_ui_pack", { packagePath });
  return {
    summary: toInstalledUiPackRecord(result.summary),
  };
}

export async function listUiPacks() {
  const result = await invoke<BackendInstalledUiPackSummary[]>("list_ui_packs");
  return result.map(toInstalledUiPackRecord);
}

export async function removeUiPack(packId: string) {
  await invoke<void>("remove_ui_pack", { packId });
}

export async function readUiPackFile(packId: string, relativePath: string) {
  return await invoke<UiPackFileResult>("read_ui_pack_file", { packId, relativePath });
}

export async function getUiPackAssetUrl(packId: string, relativePath: string) {
  return await invoke<UiPackAssetUrlResult>("get_ui_pack_asset_url", { packId, relativePath });
}
