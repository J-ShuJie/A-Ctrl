import { describe, expect, it } from "vitest";
import {
  AUTO_ENTITY_ICON_COLOR_VALUE,
  DEFAULT_FAVORITE_ENTITY_COLORS,
  normalizeFavoriteEntityColors,
  normalizeEntityIconColor,
  resolveEntityIconColor,
} from "./entityColors";

describe("entity icon colors", () => {
  it("uses one fixed default favorite color palette", () => {
    expect(DEFAULT_FAVORITE_ENTITY_COLORS).toEqual([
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
    ]);
  });

  it("resolves auto to the theme auto icon color", () => {
    expect(resolveEntityIconColor({ mode: "auto" }, "folder", "folder-1")).toBe(AUTO_ENTITY_ICON_COLOR_VALUE);
  });

  it("normalizes legacy semantic presets away from user-facing colors", () => {
    expect(normalizeEntityIconColor({ mode: "preset", value: "folder" })).toEqual({ mode: "auto" });
    expect(normalizeEntityIconColor({ mode: "preset", value: "project" })).toEqual({ mode: "auto" });
    expect(normalizeEntityIconColor({ mode: "preset", value: "amber" })).toEqual({ mode: "custom", value: "#e98a31" });
  });

  it("keeps safe custom hex colors", () => {
    expect(normalizeEntityIconColor({ mode: "custom", value: "#abc" })).toEqual({ mode: "custom", value: "#aabbcc" });
  });

  it("normalizes favorite color palettes as fixed hex values", () => {
    expect(normalizeFavoriteEntityColors([" #ABC ", "#aabbcc", "blue", "#123456"])).toEqual(["#aabbcc", "#123456"]);
  });
});
