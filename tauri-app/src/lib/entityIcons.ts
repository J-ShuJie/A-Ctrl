import type { Component } from "vue";
import { icons as lucideIcons } from "lucide-vue-next";

export type EntityIconKind = "folder" | "collection" | "project";

export interface EntityIconOption {
  name: string;
}

export const DEFAULT_ENTITY_ICONS: Record<EntityIconKind, string> = {
  folder: "folder",
  collection: "library",
  project: "file-text",
};

export const ENTITY_ICON_OPTIONS: EntityIconOption[] = [
  { name: "folder" },
  { name: "library" },
  { name: "file-text" },
  { name: "book-open" },
  { name: "notebook" },
  { name: "layers" },
  { name: "sparkles" },
  { name: "star" },
  { name: "tag" },
  { name: "archive" },
  { name: "image" },
  { name: "video" },
  { name: "bot" },
  { name: "brain" },
  { name: "lightbulb" },
  { name: "code" },
  { name: "database" },
  { name: "briefcase" },
  { name: "calendar" },
  { name: "circle-dollar-sign" },
];

function pascalToKebab(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();
}

const lucideIconEntries = Object.entries(lucideIcons as Record<string, Component>)
  .map(([name, component]) => [pascalToKebab(name), component] as const)
  .sort(([left], [right]) => left.localeCompare(right));

export const ENTITY_ICON_COMPONENTS: Record<string, Component> = Object.fromEntries(lucideIconEntries);

export const ALL_ENTITY_ICON_OPTIONS: EntityIconOption[] = lucideIconEntries.map(([name]) => ({ name }));

export const DEFAULT_FAVORITE_ENTITY_ICONS = ENTITY_ICON_OPTIONS.map((option) => option.name);

export function isKnownEntityIconName(value: string | null | undefined) {
  const iconName = value?.trim();
  return !!iconName && !!ENTITY_ICON_COMPONENTS[iconName];
}

export function normalizeFavoriteEntityIcons(value: unknown) {
  const source = Array.isArray(value) ? value : DEFAULT_FAVORITE_ENTITY_ICONS;
  const seen = new Set<string>();
  const icons = source
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => isKnownEntityIconName(item))
    .filter((item) => {
      if (seen.has(item)) {
        return false;
      }

      seen.add(item);
      return true;
    });

  return icons.length ? icons : [...DEFAULT_FAVORITE_ENTITY_ICONS];
}

export function normalizeEntityIconName(value: string | null | undefined, kind: EntityIconKind) {
  const iconName = value?.trim();
  if (iconName && isKnownEntityIconName(iconName)) {
    return iconName;
  }

  return DEFAULT_ENTITY_ICONS[kind];
}
