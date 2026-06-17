import type { SearchRecentEntry } from "../types/appUi";

const PANE_WIDTHS_STORAGE_KEY = "actrl:pane-widths";
const SEARCH_HISTORY_STORAGE_KEY = "actrl:search-history";
const RECENT_PROJECT_TARGETS_STORAGE_KEY = "actrl:recent-project-folder-ids";
const FOLDER_COLLAPSE_STORAGE_KEY = "actrl:collapsed-folder-ids";
const COLLECTION_EXPANSION_STORAGE_KEY = "actrl:expanded-collection-ids";
const FILTER_HIDDEN_FIELD_KEYS_STORAGE_KEY = "actrl:hidden-filter-field-keys";
const ASSISTANT_PET_STATE_STORAGE_KEY = "actrl:assistant-pet-state";

export const SEARCH_HISTORY_LIMIT = 5;
export const RECENT_PROJECT_TARGET_LIMIT = 5;

export type StoredPaneWidths = {
  navPaneWidth?: number;
  secondPaneWidth?: number;
};

export type StoredAssistantPetState = {
  x?: number;
  y?: number;
};

function browserLocalStorage() {
  return typeof window === "undefined" ? null : window.localStorage;
}

function readJsonStorage(key: string, warningLabel: string): unknown {
  const storage = browserLocalStorage();
  if (!storage) {
    return null;
  }

  try {
    const serialized = storage.getItem(key);
    return serialized ? JSON.parse(serialized) : null;
  } catch (error) {
    console.warn(`${warningLabel} failed to read state`, error);
    return null;
  }
}

function writeJsonStorage(key: string, value: unknown, warningLabel: string) {
  const storage = browserLocalStorage();
  if (!storage) {
    return;
  }

  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`${warningLabel} failed to save state`, error);
  }
}

export function buildSearchHistoryId(query: string, scopeValue: string, entityFilter: string) {
  return `${scopeValue}::${entityFilter}::${query.trim().toLowerCase()}`;
}

function isSearchRecentEntry(value: unknown): value is SearchRecentEntry {
  if (!value || typeof value !== "object") {
    return false;
  }

  const entry = value as Partial<SearchRecentEntry>;
  return (
    typeof entry.id === "string" &&
    typeof entry.query === "string" &&
    typeof entry.scopeValue === "string" &&
    typeof entry.scopeLabel === "string" &&
    typeof entry.entityFilter === "string"
  );
}

export function loadSearchHistoryFromStorage() {
  const parsed = readJsonStorage(SEARCH_HISTORY_STORAGE_KEY, "[searchHistory]");
  return Array.isArray(parsed)
    ? parsed.filter(isSearchRecentEntry).slice(0, SEARCH_HISTORY_LIMIT)
    : ([] as SearchRecentEntry[]);
}

export function saveSearchHistoryToStorage(entries: SearchRecentEntry[]) {
  writeJsonStorage(SEARCH_HISTORY_STORAGE_KEY, entries.slice(0, SEARCH_HISTORY_LIMIT), "[searchHistory]");
}

export function normalizeProjectTargetStorageValue(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith("folder:") || trimmed.startsWith("collection:")) {
    return trimmed;
  }

  return `folder:${trimmed}`;
}

export function loadRecentProjectTargetsFromStorage() {
  const parsed = readJsonStorage(RECENT_PROJECT_TARGETS_STORAGE_KEY, "[recentProjectTargets]");
  return Array.isArray(parsed)
    ? parsed
        .map((value) => (typeof value === "string" ? normalizeProjectTargetStorageValue(value) : null))
        .filter((value): value is string => value !== null)
        .slice(0, RECENT_PROJECT_TARGET_LIMIT)
    : [];
}

export function saveRecentProjectTargetsToStorage(targetValues: string[]) {
  writeJsonStorage(
    RECENT_PROJECT_TARGETS_STORAGE_KEY,
    targetValues.slice(0, RECENT_PROJECT_TARGET_LIMIT),
    "[recentProjectTargets]",
  );
}

export function normalizeFolderIdList(value: unknown) {
  if (!Array.isArray(value)) {
    return [] as string[];
  }

  return Array.from(
    new Set(value.filter((folderId): folderId is string => typeof folderId === "string" && !!folderId.trim())),
  );
}

export function rootFilterFieldKey(fieldKey: string) {
  return fieldKey.split("/")[0]?.trim() || fieldKey.trim();
}

export function normalizeFilterFieldKeyList(value: unknown) {
  if (!Array.isArray(value)) {
    return [] as string[];
  }

  return Array.from(
    new Set(
      value
        .filter((fieldKey): fieldKey is string => typeof fieldKey === "string")
        .map((fieldKey) => rootFilterFieldKey(fieldKey))
        .filter(Boolean),
    ),
  );
}

export function loadHiddenFilterFieldKeysFromStorage() {
  return normalizeFilterFieldKeyList(readJsonStorage(FILTER_HIDDEN_FIELD_KEYS_STORAGE_KEY, "[filterFields]"));
}

export function saveHiddenFilterFieldKeysToStorage(fieldKeys: string[]) {
  writeJsonStorage(
    FILTER_HIDDEN_FIELD_KEYS_STORAGE_KEY,
    normalizeFilterFieldKeyList(fieldKeys),
    "[filterFields]",
  );
}

export function loadCollapsedFolderIdsFromStorage() {
  return normalizeFolderIdList(readJsonStorage(FOLDER_COLLAPSE_STORAGE_KEY, "[folderCollapse]"));
}

export function saveCollapsedFolderIdsToStorage(folderIds: string[]) {
  writeJsonStorage(FOLDER_COLLAPSE_STORAGE_KEY, normalizeFolderIdList(folderIds), "[folderCollapse]");
}

export function loadExpandedCollectionIdsFromStorage() {
  return normalizeFolderIdList(readJsonStorage(COLLECTION_EXPANSION_STORAGE_KEY, "[collectionExpansion]"));
}

export function saveExpandedCollectionIdsToStorage(collectionIds: string[]) {
  writeJsonStorage(
    COLLECTION_EXPANSION_STORAGE_KEY,
    normalizeFolderIdList(collectionIds),
    "[collectionExpansion]",
  );
}

export function loadPaneWidthsFromStorage() {
  const parsed = readJsonStorage(PANE_WIDTHS_STORAGE_KEY, "[paneWidths]");
  if (!parsed || typeof parsed !== "object") {
    return null;
  }

  const widths = parsed as StoredPaneWidths;
  return {
    navPaneWidth: typeof widths.navPaneWidth === "number" && Number.isFinite(widths.navPaneWidth)
      ? widths.navPaneWidth
      : undefined,
    secondPaneWidth: typeof widths.secondPaneWidth === "number" && Number.isFinite(widths.secondPaneWidth)
      ? widths.secondPaneWidth
      : undefined,
  };
}

export function clearPaneWidthsFromStorage() {
  browserLocalStorage()?.removeItem(PANE_WIDTHS_STORAGE_KEY);
}

export function savePaneWidthsToStorage(widths: Required<StoredPaneWidths>) {
  writeJsonStorage(
    PANE_WIDTHS_STORAGE_KEY,
    {
      navPaneWidth: Math.round(widths.navPaneWidth),
      secondPaneWidth: Math.round(widths.secondPaneWidth),
    },
    "[paneWidths]",
  );
}

export function loadAssistantPetStateFromStorage() {
  const parsed = readJsonStorage(ASSISTANT_PET_STATE_STORAGE_KEY, "[assistantPet]");
  if (!parsed || typeof parsed !== "object") {
    return null;
  }

  const state = parsed as StoredAssistantPetState;
  return {
    x: typeof state.x === "number" && Number.isFinite(state.x) ? state.x : undefined,
    y: typeof state.y === "number" && Number.isFinite(state.y) ? state.y : undefined,
  };
}

export function saveAssistantPetStateToStorage(state: Required<StoredAssistantPetState>) {
  writeJsonStorage(
    ASSISTANT_PET_STATE_STORAGE_KEY,
    {
      x: Math.round(state.x),
      y: Math.round(state.y),
    },
    "[assistantPet]",
  );
}
