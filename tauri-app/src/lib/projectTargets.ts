import type { ProjectTargetOption } from "../types/appUi";
import { normalizeProjectTargetStorageValue } from "./appLocalStorage";

export type ProjectTargetDescriptor =
  | {
      kind: "folder";
      folderId: string;
    }
  | {
      kind: "collection";
      collectionId: string;
    };

export type ProjectTargetEntry = {
  value: string | null | undefined;
  tag: string;
};

export function projectTargetValueForFolder(folderId: string) {
  return `folder:${folderId}`;
}

export function projectTargetValueForCollection(collectionId: string) {
  return `collection:${collectionId}`;
}

export function parseProjectTargetValue(value: string | null | undefined): ProjectTargetDescriptor | null {
  const normalized = value ? normalizeProjectTargetStorageValue(value) : null;
  if (!normalized) {
    return null;
  }

  if (normalized.startsWith("folder:")) {
    const folderId = normalized.slice("folder:".length);
    return folderId ? { kind: "folder", folderId } : null;
  }

  if (normalized.startsWith("collection:")) {
    const collectionId = normalized.slice("collection:".length);
    return collectionId ? { kind: "collection", collectionId } : null;
  }

  return null;
}

export function buildProjectQuickTargetOptions(
  entries: ProjectTargetEntry[],
  resolveOption: (value: string | null | undefined) => ProjectTargetOption | null,
) {
  const options: ProjectTargetOption[] = [];
  const optionByValue = new Map<string, ProjectTargetOption>();

  for (const entry of entries) {
    if (!entry.value) {
      continue;
    }

    const option = resolveOption(entry.value);
    if (!option) {
      continue;
    }

    const existing = optionByValue.get(option.value);
    if (existing) {
      if (!existing.tags?.includes(entry.tag)) {
        existing.tags = [...(existing.tags ?? []), entry.tag];
      }
      continue;
    }

    const taggedOption = { ...option, tags: [entry.tag] };
    options.push(taggedOption);
    optionByValue.set(taggedOption.value, taggedOption);
  }

  return options;
}

export function rememberProjectTargetValue(
  currentValues: string[],
  value: string | null | undefined,
  resolveOption: (value: string | null | undefined) => ProjectTargetOption | null,
  limit: number,
) {
  const option = resolveOption(value);
  if (!option) {
    return null;
  }

  return [
    option.value,
    ...currentValues.filter((item) => item !== option.value),
  ].slice(0, limit);
}

export function selectedProjectTargetOption(
  value: string | null | undefined,
  primaryOptions: ProjectTargetOption[] | undefined,
  secondaryOptions: ProjectTargetOption[] | undefined,
) {
  if (!value) {
    return null;
  }

  return (
    primaryOptions?.find((option) => option.value === value) ??
    secondaryOptions?.find((option) => option.value === value) ??
    null
  );
}

export function selectedProjectTargetLabel(option: ProjectTargetOption | null, fallback: string) {
  return option?.pathLabel ?? option?.label ?? fallback;
}

export function projectTargetBrowserTargets(
  folderId: string | null | undefined,
  options: ProjectTargetOption[] | undefined,
) {
  if (!folderId) {
    return [] as ProjectTargetOption[];
  }

  return (options ?? []).filter((option) => option.folderId === folderId);
}

export function initialProjectTargetBrowserFolderId(
  selectedOption: ProjectTargetOption | null,
  folderOptions: ProjectTargetOption[] | undefined,
) {
  return selectedOption?.folderId ?? folderOptions?.find((option) => option.selectable)?.folderId ?? null;
}
