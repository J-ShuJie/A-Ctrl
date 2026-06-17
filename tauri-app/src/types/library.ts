import type { EntityIconColor } from "../lib/entityColors";

export type LibraryView = "all" | "starred" | "uncategorized" | "trash";
export type RecordStatus = "synced" | "expiring" | "needs_review" | "draft" | "trash";
export type SessionStatus = "active" | "needs_review" | "draft" | "trash";
export type AssetKind = "video" | "image" | "json";
export type FolderStatus = "active" | "trash";
export type FolderSortMode = "manual" | "name_asc" | "name_desc";
export type ItemSortMode = "manual" | "created_desc" | "created_asc" | "name_asc" | "name_desc";
export type AppLanguage = "zh-CN" | "en-US" | "de-DE" | "es-ES" | "pt-BR" | "fr-FR";
export type AppearanceDensity = "comfortable" | "default" | "compact";

export interface AppearanceUserOverrides {
  density?: AppearanceDensity | "";
  fontScale?: number;
  radiusScale?: number;
}

export interface AppearanceSettings {
  builtinPresetId: string;
  activePackId: string;
  activePackPresetId: string;
  userOverrides: AppearanceUserOverrides;
}

export interface WorkspaceViewSettings {
  folderSortMode: FolderSortMode;
  itemSortMode: ItemSortMode;
  language: AppLanguage;
  trashAutoDeleteDays: number;
  customExportDirectory: string | null;
  dialogQuickCloseEnabled: boolean;
  dialogQuickClosePrompted: boolean;
  detailOutlineDefaultOpen: boolean;
  deleteConfirmEnabled: boolean;
  appearance: AppearanceSettings;
  favoriteIcons: string[];
  favoriteColors: string[];
}

export interface FolderNode {
  id: string;
  name: string;
  icon?: string;
  iconColor?: EntityIconColor;
  parentId: string | null;
  order?: number;
  linkedProjectIds: string[];
  status?: FolderStatus;
  trashedAt?: string;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  accent: string;
}

export interface SessionFolder {
  id: string;
  projectId: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  createdAt: string;
  order?: number;
  model: string;
  platform: string;
  note: string;
  status: SessionStatus;
  previousStatus?: Exclude<SessionStatus, "trash">;
  trashedAt?: string;
}

export interface RecordPoster {
  background: string;
  glow: string;
  label: string;
}

export interface RecordField {
  id?: string;
  key?: string;
  fieldType?: string;
  label: string;
  type?: string;
  value: string;
  originalValue?: string;
  order?: number;
  assets?: AssetAttachment[];
  children?: RecordField[];
}

export interface AssetAttachment {
  id: string;
  name: string;
  kind: AssetKind;
  role: "input" | "output" | "reference";
  source: string;
  originalSource?: string;
  status: "synced" | "expiring" | "imported";
  size?: string;
  duration?: string;
  resolution?: string;
  mimeType?: string;
  sizeBytes?: number;
  origin?: string;
  storage?: string;
  relativePath?: string;
  originalFileName?: string;
  checksum?: string;
  embeddedText?: string;
  embeddedBase64?: string;
  embeddedDataBase64?: string;
}

export type DetailLayoutItemKind = "inputs" | "timing" | "field";

export interface DetailLayoutItem {
  id: string;
  kind: DetailLayoutItemKind;
  targetId?: string;
  order: number;
}

export interface GenerationRecord {
  id: string;
  sessionId: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  createdAt: string;
  order?: number;
  lastViewedAt: string;
  model: string;
  platform: string;
  requestId: string;
  prompt: string;
  seed: string;
  duration: string;
  generationElapsed?: string;
  costUsd: number;
  costLabel: string;
  statusCode?: string;
  endpoint?: string;
  runnerId?: string;
  authMethod?: string;
  sourceAccount?: string;
  jsonPayload?: string;
  importSource?: string;
  fieldLabels?: Record<string, string>;
  tags: string[];
  status: RecordStatus;
  previousStatus?: Exclude<RecordStatus, "trash">;
  trashedAt?: string;
  starredAt?: string;
  poster: RecordPoster;
  inputs: AssetAttachment[];
  outputs: AssetAttachment[];
  detailLayout?: DetailLayoutItem[];
  formFields?: RecordField[];
  extraFields: RecordField[];
  notes: string;
}

export interface WorkspaceStats {
  localStorageLabel: string;
  expiringSoon: number;
  unsyncedCount: number;
  pendingMetadata: number;
}

export type ProjectPresetFieldKey =
  | "datetime"
  | "model"
  | "resultAssets"
  | "customFields";

export interface ProjectPresetCustomField {
  id: string;
  label: string;
  value: string;
  children?: ProjectPresetCustomField[];
}

export type ProjectPresetItemLayoutKind = "customField";

export interface ProjectPresetItemLayout {
  id: string;
  kind: ProjectPresetItemLayoutKind;
  targetId?: string;
  order: number;
}

export interface ProjectPreset {
  id: string;
  name: string;
  builtin?: boolean;
  isDefault?: boolean;
  enabledFields: ProjectPresetFieldKey[];
  defaults: Partial<Record<ProjectPresetFieldKey, string>>;
  customFields: ProjectPresetCustomField[];
  itemLayout?: ProjectPresetItemLayout[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSnapshot {
  generatedAt: string;
  stats: WorkspaceStats;
  folders: FolderNode[];
  projects: WorkspaceProject[];
  sessions: SessionFolder[];
  records: GenerationRecord[];
  presets: ProjectPreset[];
}
