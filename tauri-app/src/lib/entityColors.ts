import type { EntityIconKind } from "./entityIcons";

export type EntityIconColorMode = "auto" | "custom";

export interface EntityIconColor {
  mode: EntityIconColorMode;
  value?: string;
}

export const AUTO_ENTITY_ICON_COLOR: EntityIconColor = { mode: "auto" };
export const AUTO_ENTITY_ICON_COLOR_VALUE = "var(--actrl-entity-auto-color, var(--accent))";
export const FALLBACK_ENTITY_ICON_CUSTOM_COLOR = "#d18a44";

export const DEFAULT_FAVORITE_ENTITY_COLORS = [
  "#2563eb",
  "#d18a44",
  "#2f8f5b",
  "#d84a3a",
  "#7c5cff",
  "#0891b2",
  "#7a6f62",
  "#f2b72f",
  "#e98a31",
  "#c76a91",
  "#6f91d8",
  "#64a76d",
];

const legacyAutoColorValues = new Set(["auto", "accent", "folder", "collection", "project"]);
const legacyPresetColorValues: Record<string, string> = {
  blue: "#2563eb",
  orange: "#d18a44",
  green: "#2f8f5b",
  red: "#d84a3a",
  purple: "#7c5cff",
  cyan: "#0891b2",
  gray: "#7a6f62",
  yellow: "#f2b72f",
  amber: "#e98a31",
  pink: "#c76a91",
  sky: "#6f91d8",
  sage: "#64a76d",
  rose: "#d84a3a",
  violet: "#7c5cff",
};

const hexColorPattern = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isSafeCustomEntityColor(value: string | null | undefined) {
  return hexColorPattern.test(value?.trim() ?? "");
}

function legacyPresetColor(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? legacyPresetColorValues[trimmed] : undefined;
}

export function normalizeEntityIconColor(value: unknown): EntityIconColor {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (legacyAutoColorValues.has(trimmed)) {
      return { ...AUTO_ENTITY_ICON_COLOR };
    }

    const presetColor = legacyPresetColor(trimmed);
    if (presetColor) {
      return { mode: "custom", value: presetColor };
    }

    if (isSafeCustomEntityColor(trimmed)) {
      return { mode: "custom", value: normalizeHexColor(trimmed) };
    }

    return { ...AUTO_ENTITY_ICON_COLOR };
  }

  if (!value || typeof value !== "object") {
    return { ...AUTO_ENTITY_ICON_COLOR };
  }

  const candidate = value as { mode?: unknown; value?: unknown };
  const mode = typeof candidate.mode === "string" ? candidate.mode.trim() : "";
  const rawValue = typeof candidate.value === "string" ? candidate.value.trim() : "";
  if (mode === "auto") {
    return { ...AUTO_ENTITY_ICON_COLOR };
  }

  if (mode === "custom" && isSafeCustomEntityColor(rawValue)) {
    return { mode: "custom", value: normalizeHexColor(rawValue) };
  }

  if (mode === "preset") {
    if (legacyAutoColorValues.has(rawValue)) {
      return { ...AUTO_ENTITY_ICON_COLOR };
    }

    if (isSafeCustomEntityColor(rawValue)) {
      return { mode: "custom", value: normalizeHexColor(rawValue) };
    }

    const presetColor = legacyPresetColor(rawValue);
    if (presetColor) {
      return { mode: "custom", value: presetColor };
    }
  }

  return { ...AUTO_ENTITY_ICON_COLOR };
}

export function entityIconColorEquals(left: EntityIconColor | undefined, right: EntityIconColor | undefined) {
  const normalizedLeft = normalizeEntityIconColor(left);
  const normalizedRight = normalizeEntityIconColor(right);
  return normalizedLeft.mode === normalizedRight.mode && (normalizedLeft.value ?? "") === (normalizedRight.value ?? "");
}

export function resolveEntityIconColor(
  color: EntityIconColor | undefined,
  _kind: EntityIconKind,
  _seed: string,
) {
  const normalized = normalizeEntityIconColor(color);
  if (normalized.mode === "custom" && normalized.value) {
    return normalized.value;
  }

  return AUTO_ENTITY_ICON_COLOR_VALUE;
}

export function normalizeHexColor(value: string) {
  const trimmed = value.trim();
  if (!hexColorPattern.test(trimmed)) {
    return FALLBACK_ENTITY_ICON_CUSTOM_COLOR;
  }

  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }

  return trimmed.toLowerCase();
}

export function normalizeFavoriteEntityColors(value: unknown) {
  if (!Array.isArray(value)) {
    return [...DEFAULT_FAVORITE_ENTITY_COLORS];
  }

  const source = value;
  const colors: string[] = [];
  const seen = new Set<string>();

  for (const item of source) {
    if (typeof item !== "string" || !isSafeCustomEntityColor(item)) {
      continue;
    }

    const color = normalizeHexColor(item);
    if (seen.has(color)) {
      continue;
    }

    seen.add(color);
    colors.push(color);
  }

  return colors;
}
