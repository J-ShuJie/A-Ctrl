import { describe, expect, it } from "vitest";
import {
  BUILTIN_APPEARANCE_PRESET_OPTIONS,
  BUILTIN_APPEARANCE_PRESETS,
  DEFAULT_APPEARANCE_SETTINGS,
  DEFAULT_RESOLVED_APPEARANCE,
  appearanceToCssVariables,
  defaultAppearance,
  mergeAppearances,
  normalizeAppearanceSettings,
  normalizeUiPack,
  resolveAppearance,
  validateUiPackPublicSchema,
} from "./uiPack";

describe("uiPack", () => {
  it("only exposes active builtin appearance presets", () => {
    expect(BUILTIN_APPEARANCE_PRESET_OPTIONS.map((preset) => preset.id)).toEqual([
      "default",
      "legacyWarm",
      "hardYellow",
    ]);

    const result = normalizeAppearanceSettings({
      builtinPresetId: "glassPaper",
      activePackId: "",
      activePackPresetId: "",
      userOverrides: {},
    });

    expect(result.settings.builtinPresetId).toBe("default");
  });

  it("resolves the hard yellow preset with the yellow hard-frame appearance", () => {
    const result = resolveAppearance({
      settings: {
        builtinPresetId: "hardYellow",
        activePackId: "",
        activePackPresetId: "",
        userOverrides: {},
      },
    });

    expect(result.theme.source.activePackPresetId).toBe("hardYellow");
    expect(result.theme.colors.background).toBe("#eef2f7");
    expect(result.theme.colors.accent).toBe("#f6d765");
    expect(result.theme.colors.borderStrong).toBe("#0f172a");
    expect(result.theme.components.contextMenu).toMatchObject({ arrow: "bordered" });
  });

  it("parses a valid declarative pack", () => {
    const pack = {
      schemaVersion: 2,
      type: "actrl-ui-pack",
      id: "valid-pack",
      name: "Valid Pack",
      version: "1.0.0",
      defaultPresetId: "warm",
      appearance: {
        colors: {
          accent: "#123abc",
          surface: "rgba(255, 255, 255, 0.96)",
        },
        fonts: {
          body: "rounded",
          size: "sm",
        },
        components: {
          recordsView: "table",
        },
      },
      presets: [
        {
          id: "warm",
          name: "Warm",
          colors: { background: "#fff7ed" },
        },
      ],
    };

    expect(validateUiPackPublicSchema(pack).valid).toBe(true);

    const result = normalizeUiPack(pack);
    expect(result.diagnostics).toEqual([]);
    expect(result.manifest?.id).toBe("valid-pack");
    expect(result.appearance.colors.accent).toBe("#123abc");
    expect(result.appearance.fonts.body).toBe("rounded");
    expect(result.appearance.fonts.size).toBe("sm");
    expect(result.appearance.components.recordsView).toBe("table");
    expect(result.appearance.density).toBe("default");
    expect(result.presets[0].id).toBe("warm");
  });

  it("falls back invalid tokens item by item", () => {
    const result = normalizeUiPack({
      schemaVersion: 2,
      type: "actrl-ui-pack",
      id: "invalid-token-pack",
      preset: "missing",
      appearance: {
        colors: {
          accent: "url(https://example.invalid/asset.png)",
          text: "#111111",
        },
        fonts: {
          body: "remote-font",
          mono: "mono",
        },
        components: {
          recordsView: "script",
          sidebarWidth: "wide",
        },
        selectors: {
          ".app": { display: "none" },
        },
      },
    });

    expect(result.appearance.colors.accent).toBe(defaultAppearance.colors.accent);
    expect(result.appearance.colors.text).toBe("#111111");
    expect(result.appearance.fonts.body).toBe(defaultAppearance.fonts.body);
    expect(result.appearance.fonts.mono).toBe("mono");
    expect(result.appearance.components.recordsView).toBe(defaultAppearance.components.recordsView);
    expect(result.appearance.components.sidebarWidth).toBe("wide");
    expect(result.diagnostics.map((item) => item.path)).toEqual(
      expect.arrayContaining([
        "$.preset",
        "$.appearance.colors.accent",
        "$.appearance.fonts.body",
        "$.appearance.components.recordsView",
        "$.appearance.selectors",
      ]),
    );
  });

  it("merges layers without mutating the base appearance", () => {
    const merged = mergeAppearances(BUILTIN_APPEARANCE_PRESETS.default, {
      colors: { background: "#000000" },
      spacing: { controlHeight: "lg" },
      components: { recordsView: "gallery" },
    });

    expect(merged.colors.background).toBe("#000000");
    expect(merged.spacing.controlHeight).toBe("lg");
    expect(merged.spacing.pagePadding).toBe("md");
    expect(merged.components.recordsView).toBe("gallery");
    expect(BUILTIN_APPEARANCE_PRESETS.default.colors.background).toBe(defaultAppearance.colors.background);
    expect(BUILTIN_APPEARANCE_PRESETS.default.components.recordsView).toBe("list");
  });

  it("outputs controlled CSS variables", () => {
    const appearance = mergeAppearances(defaultAppearance, {
      colors: { accent: "#00aa88" },
      fonts: { body: "serif" },
      radii: { control: "lg" },
      components: { sidebarWidth: "narrow", mediaAspect: "poster" },
    });

    expect(appearanceToCssVariables(appearance)).toMatchObject({
      "--actrl-color-accent": "#00aa88",
      "--actrl-font-body": "Georgia, \"Times New Roman\", serif",
      "--actrl-radius-control": "12px",
      "--actrl-sidebar-width": "220px",
      "--actrl-media-aspect": "3 / 4",
      "--actrl-button-primary-bg": "#00aa88",
    });
  });

  it("normalizes appearance settings and keeps external pack preset ids", () => {
    const result = normalizeAppearanceSettings({
      builtinPresetId: "default",
      activePackId: "pack-a",
      activePackPresetId: "pack-warm",
      userOverrides: {
        density: "comfortable",
        fontScale: 1.2,
        radiusScale: 9,
      },
    });

    expect(result.settings).toEqual({
      ...DEFAULT_APPEARANCE_SETTINGS,
      builtinPresetId: "default",
      activePackId: "pack-a",
      activePackPresetId: "pack-warm",
      userOverrides: {
        density: "comfortable",
        fontScale: 1.2,
      },
    });
    expect(result.diagnostics.map((item) => item.path)).toEqual(
      expect.arrayContaining(["$.userOverrides.radiusScale"]),
    );
  });

  it("resolves builtin presets, installed packs, and user overrides", () => {
    const result = resolveAppearance({
      settings: {
        builtinPresetId: "default",
        activePackId: "pack-a",
        activePackPresetId: "default",
        userOverrides: {
          density: "comfortable",
          fontScale: 1.25,
          radiusScale: 12,
        },
      },
      installedPacks: [
        {
          id: "pack-a",
          presetId: "default",
          appearance: {
            colors: { accent: "#00aa88" },
            radii: { control: "lg" },
          },
        },
      ],
    });

    expect(DEFAULT_RESOLVED_APPEARANCE.source.builtinPresetId).toBe("default");
    expect(result.theme.source).toEqual({
      builtinPresetId: "default",
      activePackId: "pack-a",
      activePackPresetId: "default",
    });
    expect(result.theme.colors.accent).toBe("#00aa88");
    expect(result.theme.components.recordsView).toBe("list");
    expect(result.theme.density).toBe("comfortable");
    expect(appearanceToCssVariables(result.theme)).toMatchObject({
      "--actrl-font-size-base": "17.5px",
      "--actrl-radius-control": "12px",
    });
  });

  it("resolves external pack presets over pack base appearance", () => {
    const result = resolveAppearance({
      settings: {
        builtinPresetId: "default",
        activePackId: "pack-a",
        activePackPresetId: "pack-warm",
        userOverrides: {},
      },
      installedPacks: [
        {
          id: "pack-a",
          defaultPresetId: "pack-warm",
          appearance: {
            colors: { accent: "#00aa88" },
            components: { recordsView: "gallery" },
          },
          presets: [
            {
              id: "pack-warm",
              name: "Pack Warm",
              appearance: {
                colors: { accent: "#aa5500" },
                components: { recordsView: "media" },
              },
            },
          ],
        },
      ],
    });

    expect(result.theme.source.activePackPresetId).toBe("pack-warm");
    expect(result.theme.colors.accent).toBe("#aa5500");
    expect(result.theme.components.recordsView).toBe("media");
  });
});
