import type { ErrorObject } from "ajv";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { z } from "zod";

export const uiPackPresetIds = [
  "default",
  "legacyWarm",
  "hardYellow",
] as const;

const disabledUiPackPresetIds = [
  "retroHard",
  "glassPaper",
] as const;

const allUiPackPresetIds = [
  ...uiPackPresetIds,
  ...disabledUiPackPresetIds,
] as const;

export const colorTokenKeys = [
  "background",
  "canvas",
  "surface",
  "surfaceMuted",
  "surfaceRaised",
  "surfaceInverse",
  "text",
  "textMuted",
  "textSubtle",
  "textInverse",
  "border",
  "borderStrong",
  "accent",
  "accentSoft",
  "accentText",
  "entityAuto",
  "selected",
  "danger",
  "dangerSoft",
  "warning",
  "warningSoft",
  "success",
  "successSoft",
  "info",
  "infoSoft",
  "shadow",
  "overlay",
] as const;

export const fontFamilyValues = ["system", "serif", "mono", "rounded"] as const;
export const fontSizeValues = ["sm", "md", "lg"] as const;
export const spacingScaleValues = ["compact", "default", "comfortable"] as const;
export const controlHeightValues = ["sm", "md", "lg"] as const;
export const pagePaddingValues = ["sm", "md", "lg"] as const;
export const radiusValues = ["none", "xs", "sm", "md", "lg", "xl", "xxl", "panel", "pill", "full"] as const;
export const shadowValues = ["none", "sm", "md", "lg", "softSm", "softLg", "hard", "innerFocus"] as const;
export const densityValues = ["compact", "default", "comfortable"] as const;
export const sidebarWidthValues = ["narrow", "default", "wide", "extraWide"] as const;
export const collapsedWidthValues = ["iconOnly", "compact", "comfortable"] as const;
export const recordsViewValues = ["list", "table", "gallery", "media"] as const;
export const mediaAspectValues = ["square", "video", "poster", "original"] as const;
export const tableDensityValues = ["compact", "default", "comfortable"] as const;
export const borderStyleValues = ["solid", "dashed", "dotted"] as const;
export const borderTokenValues = ["none", "hairline", "strong", "heavy", "dashed", "transparent"] as const;
export const patternKindValues = ["solid", "layeredGradient", "repeatingLines", "dotNoise", "glass", "clip", "stripes", "ticks", "image"] as const;
export const componentVariantValues = [
  "plain",
  "soft",
  "outlined",
  "filled",
  "elevated",
  "hardBorder",
  "retroHard",
  "paper",
  "glass",
  "darkGlass",
  "clay",
  "pressed",
  "slant",
  "sectioned",
  "compact",
  "dense",
  "mediaDark",
  "striped",
  "tick",
] as const;
export const motionDurationValues = ["none", "fast", "normal", "slow"] as const;
export const motionEasingValues = ["linear", "standard", "emphasized"] as const;
export const motionTransformValues = ["none", "liftSm", "liftMd", "xSm", "press"] as const;
export const progressAnimationValues = ["none", "stripeMove", "shimmer", "scan", "pulseFront"] as const;
export const radiusScaleValues = [0, 4, 6, 12, 24] as const;
export const defaultRadiusScale = 6;

export type UiPackPresetId = (typeof allUiPackPresetIds)[number];
export type ColorTokenKey = (typeof colorTokenKeys)[number];
export type FontFamilyToken = (typeof fontFamilyValues)[number];
export type FontSizeToken = (typeof fontSizeValues)[number];
export type SpacingScaleToken = (typeof spacingScaleValues)[number];
export type ControlHeightToken = (typeof controlHeightValues)[number];
export type PagePaddingToken = (typeof pagePaddingValues)[number];
export type RadiusToken = (typeof radiusValues)[number];
export type ShadowToken = (typeof shadowValues)[number];
export type DensityToken = (typeof densityValues)[number];
export type SidebarWidthToken = (typeof sidebarWidthValues)[number];
export type CollapsedWidthToken = (typeof collapsedWidthValues)[number];
export type RecordsViewToken = (typeof recordsViewValues)[number];
export type MediaAspectToken = (typeof mediaAspectValues)[number];
export type TableDensityToken = (typeof tableDensityValues)[number];
export type BorderStyleToken = (typeof borderStyleValues)[number];
export type BorderToken = (typeof borderTokenValues)[number];
export type PatternKindToken = (typeof patternKindValues)[number];
export type ComponentVariantToken = (typeof componentVariantValues)[number];
export type MotionDurationToken = (typeof motionDurationValues)[number];
export type MotionEasingToken = (typeof motionEasingValues)[number];
export type MotionTransformToken = (typeof motionTransformValues)[number];
export type ProgressAnimationToken = (typeof progressAnimationValues)[number];

export type UiPackColors = Record<ColorTokenKey, string>;

export interface UiPackFonts {
  body: FontFamilyToken;
  mono: FontFamilyToken;
  display: FontFamilyToken;
  size: FontSizeToken;
  scale: number;
}

export interface UiPackSpacing {
  scale: SpacingScaleToken;
  controlHeight: ControlHeightToken;
  pagePadding: PagePaddingToken;
  sectionGap: SpacingScaleToken;
  itemGap: SpacingScaleToken;
}

export interface UiPackRadii {
  surface: RadiusToken;
  control: RadiusToken;
  pill: RadiusToken;
  card: RadiusToken;
  modal: RadiusToken;
}

export interface UiPackBorder {
  width: number;
  style: BorderStyleToken;
  color: string;
}

export interface UiPackShadowLayer {
  inset?: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

export type UiPackShadows = Record<ShadowToken, UiPackShadowLayer[]>;

export interface UiPackPattern {
  kind: PatternKindToken;
  base?: string;
  color?: string;
  tint?: string;
  opacity?: number;
  blur?: "none" | "sm" | "md" | "lg";
  saturation?: number;
  layers?: Array<Record<string, unknown>>;
  lineColor?: string;
  dotColor?: string;
  gap?: number;
  cellSize?: number;
  dotSize?: number;
  amount?: number;
  shape?: "none" | "slant" | "slab" | "ticket";
  asset?: string;
}

export interface UiPackSurfaceStyle {
  fill?: string;
  text?: string;
  mutedText?: string;
  border?: BorderToken | string;
  borderTop?: BorderToken | string;
  borderRight?: BorderToken | string;
  borderBottom?: BorderToken | string;
  borderLeft?: BorderToken | string;
  radius?: RadiusToken;
  shadow?: ShadowToken | string;
  outline?: BorderToken | string;
  ring?: string;
  pattern?: string;
  shape?: string;
  overlay?: string;
  arrow?: "none" | "plain" | "bordered";
  opacity?: number;
}

export interface UiPackStateStyle extends UiPackSurfaceStyle {
  transform?: MotionTransformToken;
  transition?: MotionDurationToken;
  animation?: ProgressAnimationToken;
}

export interface UiPackComponentStyle extends UiPackSurfaceStyle {
  variant?: ComponentVariantToken;
  height?: "sm" | "md" | "lg" | "xl";
  width?: SidebarWidthToken | CollapsedWidthToken | "auto" | "full";
  minWidth?: SidebarWidthToken | CollapsedWidthToken | "auto";
  maxWidth?: SidebarWidthToken | "none";
  padding?: SpacingScaleToken;
  gap?: SpacingScaleToken;
  iconBox?: "none" | "soft" | "outlined" | "filled" | "hardBorder";
  divider?: BorderToken | string;
  transform?: MotionTransformToken;
  transition?: MotionDurationToken;
  animation?: ProgressAnimationToken;
  valuePlacement?: "none" | "insideStart" | "insideEnd" | "outsideEnd";
  states?: Record<string, UiPackStateStyle>;
}

export interface UiPackComponents {
  sidebarWidth: SidebarWidthToken;
  collapsedSidebarWidth: CollapsedWidthToken;
  recordsView: RecordsViewToken;
  mediaAspect: MediaAspectToken;
  tableDensity: TableDensityToken;
  [key: string]: UiPackComponentStyle | string | undefined;
}

export interface UiPackMotion {
  duration: MotionDurationToken;
  easing: MotionEasingToken;
  hoverLift: MotionTransformToken;
  itemHoverShift: MotionTransformToken;
  collapse: "none" | "widthFade";
  progressAnimation: ProgressAnimationToken;
  reduceMotionFallback: "static" | "minimal";
}

export interface UiPackAppearance {
  colors: UiPackColors;
  fonts: UiPackFonts;
  spacing: UiPackSpacing;
  radii: UiPackRadii;
  borders: Record<BorderToken, UiPackBorder>;
  shadows: UiPackShadows;
  patterns: Record<string, UiPackPattern>;
  surfaces: Record<string, UiPackSurfaceStyle>;
  components: UiPackComponents;
  states: Record<string, UiPackStateStyle>;
  motion: UiPackMotion;
  density: DensityToken;
}

export type AppearanceSettings = {
  builtinPresetId: string;
  activePackId: string;
  activePackPresetId: string;
  userOverrides: {
    density?: DensityToken | "";
    fontScale?: number;
    radiusScale?: number;
  };
};

export type ResolvedAppearanceTheme = UiPackAppearance & {
  fontScale: number;
  radiusScale?: number;
  source: {
    builtinPresetId: UiPackPresetId;
    activePackId: string;
    activePackPresetId: string;
  };
};

export interface InstalledUiPackSummary {
  id: string;
  name?: string;
  version?: string;
  author?: string;
  preview?: string;
  installedAt?: string;
  directoryName?: string;
  presetId?: string;
  defaultPresetId?: string;
  appearance?: UiPackAppearanceInput;
  presets?: UiPackPresetSummary[];
}

export interface UiPackPresetSummary {
  id: string;
  name?: string;
  appearance: UiPackAppearanceInput;
}

export interface UiPackBuiltinPresetSummary {
  id: UiPackPresetId;
  label: string;
  appearance: UiPackAppearance;
}

export interface NormalizeAppearanceSettingsResult {
  settings: AppearanceSettings;
  diagnostics: UiPackDiagnostic[];
}

export interface ResolveAppearanceInput {
  settings?: unknown;
  installedPacks?: InstalledUiPackSummary[];
}

export interface ResolveAppearanceResult {
  settings: AppearanceSettings;
  theme: ResolvedAppearanceTheme;
  diagnostics: UiPackDiagnostic[];
}

export type UiPackAppearanceInput = Partial<{
  colors: Partial<UiPackColors>;
  fonts: Partial<UiPackFonts>;
  typography: Partial<UiPackFonts>;
  spacing: Partial<UiPackSpacing>;
  radii: Partial<UiPackRadii>;
  radius: Partial<UiPackRadii>;
  borders: Record<string, Partial<UiPackBorder>>;
  border: Record<string, Partial<UiPackBorder>>;
  shadows: Record<string, UiPackShadowLayer[]>;
  shadow: Record<string, UiPackShadowLayer[]>;
  patterns: Record<string, Partial<UiPackPattern>>;
  surfaces: Record<string, UiPackSurfaceStyle>;
  components: Partial<UiPackComponents>;
  states: Record<string, UiPackStateStyle>;
  motion: Partial<UiPackMotion>;
  density: DensityToken;
}>;

export interface UiPackManifest {
  schemaVersion?: 1 | 2;
  type?: "actrl-ui-pack";
  id: string;
  name?: string;
  version?: string;
  author?: string;
  preview?: string;
  minAppVersion?: string;
  defaultPresetId?: string;
  compatibility?: { appearanceSpec?: string };
  preset?: UiPackPresetId;
  appearance?: UiPackAppearanceInput;
}

export type UiPackDiagnosticSeverity = "warning" | "error";

export interface UiPackDiagnostic {
  path: string;
  code: string;
  message: string;
  severity: UiPackDiagnosticSeverity;
  file?: string;
}

export interface NormalizeUiPackResult {
  manifest: UiPackManifest | null;
  appearance: UiPackAppearance;
  presets: UiPackPresetSummary[];
  diagnostics: UiPackDiagnostic[];
}

export interface UiPackSchemaValidationResult {
  valid: boolean;
  errors: ErrorObject[];
}

const colorValuePattern = /^(#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgb\(\s*(?:\d{1,3}\s*,\s*){2}\d{1,3}\s*\)|rgba\(\s*(?:\d{1,3}\s*,\s*){3}(?:0|1|0?\.\d+)\s*\)|hsl\(\s*\d{1,3}(?:deg)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*\)|hsla\(\s*\d{1,3}(?:deg)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*,\s*(?:0|1|0?\.\d+)\s*\))$/;
const safeIdPattern = /^[a-z0-9][a-z0-9.-]*$/;

export const colorValueSchema = z.string().regex(colorValuePattern);
const colorSchema = z.object(Object.fromEntries(colorTokenKeys.map((key) => [key, colorValueSchema])) as Record<ColorTokenKey, typeof colorValueSchema>);
const shadowLayerSchema = z.object({
  inset: z.boolean().optional(),
  x: z.number().min(-64).max(64),
  y: z.number().min(-64).max(64),
  blur: z.number().min(0).max(120),
  spread: z.number().min(-32).max(32),
  color: colorValueSchema,
});
const borderSchema = z.object({
  width: z.number().min(0).max(8),
  style: z.enum(borderStyleValues),
  color: z.string().min(1),
});
const patternSchema = z.object({
  kind: z.enum(patternKindValues),
}).catchall(z.unknown());
const styleSlotSchema = z.object({
  variant: z.enum(componentVariantValues).optional(),
}).catchall(z.unknown());

export const uiPackAppearanceSchema = z.object({
  colors: colorSchema,
  fonts: z.object({
    body: z.enum(fontFamilyValues),
    mono: z.enum(fontFamilyValues),
    display: z.enum(fontFamilyValues),
    size: z.enum(fontSizeValues),
    scale: z.number().min(0.75).max(1.5),
  }),
  spacing: z.object({
    scale: z.enum(spacingScaleValues),
    controlHeight: z.enum(controlHeightValues),
    pagePadding: z.enum(pagePaddingValues),
    sectionGap: z.enum(spacingScaleValues),
    itemGap: z.enum(spacingScaleValues),
  }),
  radii: z.object({
    surface: z.enum(radiusValues),
    control: z.enum(radiusValues),
    pill: z.enum(radiusValues),
    card: z.enum(radiusValues),
    modal: z.enum(radiusValues),
  }),
  borders: z.record(z.enum(borderTokenValues), borderSchema),
  shadows: z.record(z.enum(shadowValues), z.array(shadowLayerSchema)),
  patterns: z.record(z.string(), patternSchema),
  surfaces: z.record(z.string(), styleSlotSchema),
  components: z.record(z.string(), z.union([styleSlotSchema, z.string()])),
  states: z.record(z.string(), styleSlotSchema),
  motion: z.object({
    duration: z.enum(motionDurationValues),
    easing: z.enum(motionEasingValues),
    hoverLift: z.enum(motionTransformValues),
    itemHoverShift: z.enum(motionTransformValues),
    collapse: z.enum(["none", "widthFade"]),
    progressAnimation: z.enum(progressAnimationValues),
    reduceMotionFallback: z.enum(["static", "minimal"]),
  }),
  density: z.enum(densityValues),
});

export const uiPackAppearanceInputSchema = z.object({
  colors: colorSchema.partial().optional(),
  fonts: uiPackAppearanceSchema.shape.fonts.partial().optional(),
  typography: uiPackAppearanceSchema.shape.fonts.partial().optional(),
  spacing: uiPackAppearanceSchema.shape.spacing.partial().optional(),
  radii: uiPackAppearanceSchema.shape.radii.partial().optional(),
  radius: uiPackAppearanceSchema.shape.radii.partial().optional(),
  borders: z.record(z.string(), borderSchema.partial()).optional(),
  border: z.record(z.string(), borderSchema.partial()).optional(),
  shadows: z.record(z.string(), z.array(shadowLayerSchema)).optional(),
  shadow: z.record(z.string(), z.array(shadowLayerSchema)).optional(),
  patterns: z.record(z.string(), patternSchema.partial()).optional(),
  surfaces: z.record(z.string(), styleSlotSchema).optional(),
  components: z.record(z.string(), z.union([styleSlotSchema, z.string()])).optional(),
  states: z.record(z.string(), styleSlotSchema).optional(),
  motion: uiPackAppearanceSchema.shape.motion.partial().optional(),
  density: z.enum(densityValues).optional(),
});

export const uiPackManifestSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2)]),
  type: z.literal("actrl-ui-pack"),
  id: z.string().regex(safeIdPattern),
  name: z.string().min(1).optional(),
  version: z.string().min(1).optional(),
  author: z.string().optional(),
  preview: z.string().optional(),
  minAppVersion: z.string().optional(),
  defaultPresetId: z.string().optional(),
  compatibility: z.object({ appearanceSpec: z.string().optional() }).optional(),
  preset: z.enum(uiPackPresetIds).optional(),
  appearance: uiPackAppearanceInputSchema.optional(),
});

function createBorder(width: number, color: string, style: BorderStyleToken = "solid"): UiPackBorder {
  return { width, style, color };
}

function shadowLayer(x: number, y: number, blur: number, spread: number, color: string, inset = false): UiPackShadowLayer {
  return inset ? { inset, x, y, blur, spread, color } : { x, y, blur, spread, color };
}

export const defaultAppearance: UiPackAppearance = {
  colors: {
    background: "#f6f7fb",
    canvas: "#f6f7fb",
    surface: "#ffffff",
    surfaceMuted: "#eef1f6",
    surfaceRaised: "#ffffff",
    surfaceInverse: "#111827",
    text: "#18202f",
    textMuted: "#667085",
    textSubtle: "#98a2b3",
    textInverse: "#ffffff",
    border: "#d9dee8",
    borderStrong: "#18202f",
    accent: "#2563eb",
    accentSoft: "#dbeafe",
    accentText: "#ffffff",
    entityAuto: "#2563eb",
    selected: "#2563eb",
    danger: "#dc2626",
    dangerSoft: "#fee2e2",
    warning: "#d97706",
    warningSoft: "#fef3c7",
    success: "#16a34a",
    successSoft: "#dcfce7",
    info: "#0284c7",
    infoSoft: "#e0f2fe",
    shadow: "rgba(15, 23, 42, 0.16)",
    overlay: "rgba(15, 23, 42, 0.38)",
  },
  fonts: {
    body: "system",
    mono: "mono",
    display: "system",
    size: "md",
    scale: 1,
  },
  spacing: {
    scale: "default",
    controlHeight: "md",
    pagePadding: "md",
    sectionGap: "default",
    itemGap: "default",
  },
  radii: {
    surface: "md",
    control: "md",
    pill: "full",
    card: "lg",
    modal: "lg",
  },
  borders: {
    none: createBorder(0, "transparent"),
    hairline: createBorder(1, "border"),
    strong: createBorder(2, "borderStrong"),
    heavy: createBorder(4, "borderStrong"),
    dashed: createBorder(1, "border", "dashed"),
    transparent: createBorder(2, "transparent"),
  },
  shadows: {
    none: [],
    sm: [shadowLayer(0, 1, 2, 0, "rgba(15, 23, 42, 0.08)")],
    md: [shadowLayer(0, 8, 20, 0, "rgba(15, 23, 42, 0.12)")],
    lg: [shadowLayer(0, 18, 40, 0, "rgba(15, 23, 42, 0.16)")],
    softSm: [shadowLayer(0, 8, 18, 0, "rgba(15, 23, 42, 0.08)")],
    softLg: [shadowLayer(0, 18, 42, 0, "rgba(15, 23, 42, 0.16)")],
    hard: [shadowLayer(8, 8, 0, 0, "rgba(15, 23, 42, 0.18)")],
    innerFocus: [shadowLayer(0, 0, 0, 2, "rgba(37, 99, 235, 0.22)", true)],
  },
  patterns: {
    app: { kind: "layeredGradient", base: "background" },
    surface: { kind: "solid", base: "surface" },
    glass: { kind: "glass", tint: "surface", opacity: 0.72, blur: "md", saturation: 1.4 },
    paperLines: { kind: "repeatingLines", base: "surface", lineColor: "rgba(15, 23, 42, 0.07)", gap: 8 },
    dotNoise: { kind: "dotNoise", base: "surface", dotColor: "rgba(15, 23, 42, 0.08)", dotSize: 1, cellSize: 10 },
    slant: { kind: "clip", shape: "slant", amount: 12 },
  },
  surfaces: {
    "app.frame": { fill: "app", text: "text" },
    "app.canvas": { fill: "canvas", text: "text", border: "none", radius: "none", shadow: "none" },
    "workspace.pane": { fill: "surfaceMuted", text: "text", border: "hairline", radius: "none", shadow: "none" },
    "dialog.backdrop": { fill: "overlay" },
    "dialog.surface": { fill: "surface", text: "text", border: "hairline", radius: "lg", shadow: "lg" },
    "popover.surface": { fill: "surface", text: "text", border: "hairline", radius: "lg", shadow: "md", arrow: "plain" },
    "contextMenu.surface": { fill: "surface", text: "text", border: "hairline", radius: "md", shadow: "md" },
    "media.darkFrame": { fill: "surfaceInverse", text: "textInverse", border: "none", radius: "md", shadow: "none" },
  },
  components: {
    sidebarWidth: "default",
    collapsedSidebarWidth: "compact",
    recordsView: "list",
    mediaAspect: "video",
    tableDensity: "default",
    button: { variant: "soft", fill: "surface", text: "text", border: "hairline", radius: "md", shadow: "sm" },
    "button.primary": { variant: "filled", fill: "accent", text: "accentText", border: "transparent", radius: "md", shadow: "sm" },
    "button.secondary": { variant: "outlined", fill: "surface", text: "text", border: "hairline", radius: "md", shadow: "sm" },
    "button.ghost": { variant: "plain", fill: "rgba(255, 255, 255, 0)", text: "textMuted", border: "transparent", radius: "md", shadow: "none" },
    "button.destructive": { variant: "filled", fill: "danger", text: "textInverse", border: "transparent", radius: "md", shadow: "sm" },
    iconButton: { variant: "soft", fill: "surface", text: "textMuted", border: "hairline", radius: "md", shadow: "none" },
    input: { variant: "outlined", fill: "surface", text: "text", border: "hairline", radius: "md", shadow: "none" },
    dialog: { variant: "soft", fill: "surface", border: "hairline", radius: "lg", shadow: "lg" },
    contextMenu: { variant: "soft", fill: "surface", border: "hairline", radius: "md", shadow: "md", arrow: "none" },
    progress: { variant: "soft", fill: "accent", border: "none", radius: "pill", valuePlacement: "none", animation: "none" },
    tabs: { variant: "soft", fill: "surfaceMuted", text: "textMuted", border: "none", radius: "md", shadow: "none" },
    table: { variant: "soft", fill: "surface", text: "textMuted", border: "hairline", radius: "lg", shadow: "sm" },
    toast: { variant: "elevated", fill: "surface", text: "text", border: "hairline", radius: "md", shadow: "md" },
    tooltip: { variant: "filled", fill: "surfaceInverse", text: "textInverse", border: "none", radius: "md", shadow: "md" },
    badge: { variant: "soft", fill: "surfaceMuted", text: "textMuted", border: "hairline", radius: "md" },
    skeleton: { variant: "soft", fill: "surfaceMuted", border: "hairline", radius: "md" },
    tree: { variant: "soft", fill: "surfaceMuted", border: "none", radius: "md" },
    recordCard: { variant: "elevated", fill: "surfaceInverse", text: "textInverse", border: "none", radius: "lg", shadow: "md" },
  },
  states: {
    hover: { fill: "accentSoft", text: "text", transform: "none", transition: "fast" },
    active: { fill: "accentSoft", text: "text", transform: "press", transition: "fast" },
    focusVisible: { ring: "selected" },
    selected: { fill: "accentSoft", text: "text", border: "strong" },
    disabled: { opacity: 0.45 },
    danger: { fill: "danger", text: "textInverse" },
    success: { fill: "successSoft", text: "success" },
    warning: { fill: "warningSoft", text: "warning" },
    error: { fill: "dangerSoft", text: "danger" },
    dragOver: { fill: "accentSoft", border: "strong" },
    highlighted: { fill: "accentSoft", border: "strong" },
  },
  motion: {
    duration: "fast",
    easing: "standard",
    hoverLift: "none",
    itemHoverShift: "none",
    collapse: "widthFade",
    progressAnimation: "none",
    reduceMotionFallback: "static",
  },
  density: "default",
};

export const legacyWarmAppearance: UiPackAppearance = mergeAppearances(defaultAppearance, {
  colors: {
    background: "#f8f2ea",
    canvas: "#fff9f2",
    surface: "#fbf7f2",
    surfaceMuted: "#f7f3ee",
    surfaceRaised: "#fffdf8",
    surfaceInverse: "#17130f",
    text: "#1d241f",
    textMuted: "#6d675d",
    textSubtle: "#8a8175",
    textInverse: "#ffffff",
    border: "rgba(122, 102, 77, 0.14)",
    borderStrong: "#7a664d",
    accent: "#d18a44",
    accentSoft: "rgba(209, 138, 68, 0.14)",
    accentText: "#ffffff",
    entityAuto: "#d18a44",
    selected: "#d18a44",
    danger: "#b84c3d",
    dangerSoft: "rgba(184, 76, 61, 0.10)",
    warning: "#b76b1b",
    warningSoft: "#fff6eb",
    success: "#2e8b57",
    successSoft: "#ecfbef",
    info: "#4c6cb0",
    infoSoft: "rgba(76, 108, 176, 0.12)",
    shadow: "rgba(31, 24, 18, 0.16)",
    overlay: "rgba(18, 16, 13, 0.26)",
  },
  radii: { surface: "none", control: "none", modal: "none", card: "md" },
  shadows: {
    sm: [shadowLayer(0, 1, 2, 0, "rgba(31, 24, 18, 0.08)")],
    md: [shadowLayer(0, 8, 20, 0, "rgba(31, 24, 18, 0.12)")],
    lg: [shadowLayer(0, 18, 40, 0, "rgba(31, 24, 18, 0.16)")],
    hard: [shadowLayer(8, 8, 0, 0, "rgba(31, 24, 18, 0.18)")],
  },
  patterns: {
    app: {
      kind: "layeredGradient",
      layers: [
        { type: "radial", at: "topLeft", color: "rgba(216, 189, 157, 0.45)", size: 24 },
        { type: "radial", at: "topRight", color: "rgba(149, 176, 166, 0.2)", size: 26 },
        { type: "linear", angle: 180, from: "background", to: "#efe5d8" },
      ],
    },
  },
});

export const retroHardAppearance: UiPackAppearance = mergeAppearances(defaultAppearance, {
  colors: {
    background: "#eef2f7",
    canvas: "#fff8dc",
    surface: "#fffdf2",
    surfaceMuted: "#fff8db",
    surfaceRaised: "#fff1ad",
    surfaceInverse: "#0f172a",
    text: "#0f172a",
    textMuted: "#475569",
    textSubtle: "#64748b",
    textInverse: "#ffffff",
    border: "#0f172a",
    borderStrong: "#0f172a",
    accent: "#facc15",
    accentSoft: "#fff1ad",
    accentText: "#0f172a",
    selected: "#2563eb",
    shadow: "rgba(15, 23, 42, 0.18)",
    overlay: "rgba(15, 23, 42, 0.40)",
  },
  radii: { surface: "panel", control: "lg", modal: "panel", card: "xxl" },
  borders: {
    hairline: createBorder(2, "borderStrong"),
    strong: createBorder(2, "borderStrong"),
    heavy: createBorder(4, "borderStrong"),
  },
  shadows: {
    sm: [shadowLayer(4, 4, 0, 0, "rgba(15, 23, 42, 0.16)")],
    md: [shadowLayer(6, 6, 0, 0, "rgba(15, 23, 42, 0.18)")],
    lg: [shadowLayer(8, 8, 0, 0, "rgba(15, 23, 42, 0.18)")],
    hard: [shadowLayer(8, 8, 0, 0, "rgba(15, 23, 42, 0.18)")],
  },
  components: {
    button: { variant: "hardBorder", fill: "surfaceRaised", text: "text", border: "strong", radius: "lg", shadow: "hard" },
    iconButton: { variant: "hardBorder", fill: "surfaceRaised", text: "text", border: "strong", radius: "lg", shadow: "none" },
    dialog: { variant: "retroHard", fill: "surfaceRaised", text: "text", border: "heavy", radius: "panel", shadow: "hard" },
    contextMenu: { variant: "retroHard", fill: "surface", text: "text", border: "strong", radius: "xl", shadow: "hard", arrow: "bordered" },
    progress: { variant: "hardBorder", fill: "accent", text: "text", border: "strong", radius: "xl", valuePlacement: "insideEnd", animation: "none" },
    tree: { variant: "sectioned", fill: "surface", border: "strong", radius: "xl" },
  },
  motion: { hoverLift: "liftSm", itemHoverShift: "xSm", progressAnimation: "none" },
  patterns: {
    app: { kind: "solid", base: "background" },
    warmPanel: {
      kind: "layeredGradient",
      layers: [
        { type: "radial", at: "topLeft", color: "rgba(250, 204, 21, 0.16)", size: 30 },
        { type: "solid", color: "#fff8dc" },
      ],
    },
    paperLines: { kind: "repeatingLines", base: "surfaceRaised", lineColor: "rgba(15, 23, 42, 0.07)", gap: 8 },
  },
});

export const glassPaperAppearance: UiPackAppearance = mergeAppearances(defaultAppearance, {
  colors: {
    background: "#eef2f7",
    canvas: "#f8fafc",
    surface: "rgba(255, 255, 255, 0.86)",
    surfaceMuted: "rgba(248, 250, 252, 0.76)",
    surfaceRaised: "rgba(255, 255, 255, 0.94)",
    border: "rgba(148, 163, 184, 0.32)",
    borderStrong: "#64748b",
    shadow: "rgba(59, 130, 246, 0.18)",
    overlay: "rgba(15, 23, 42, 0.34)",
  },
  radii: { surface: "xxl", control: "lg", modal: "panel", card: "xxl" },
  shadows: {
    md: [shadowLayer(8, 8, 22, 0, "rgba(148, 163, 184, 0.28)"), shadowLayer(-8, -8, 22, 0, "rgba(255, 255, 255, 0.70)")],
    lg: [shadowLayer(0, 26, 60, 0, "rgba(59, 130, 246, 0.18)")],
  },
  components: {
    button: { variant: "glass", fill: "surface", text: "text", border: "hairline", radius: "lg", shadow: "md" },
    dialog: { variant: "paper", fill: "surfaceRaised", text: "text", border: "hairline", radius: "panel", shadow: "lg" },
    contextMenu: { variant: "glass", fill: "surface", text: "text", border: "hairline", radius: "xxl", shadow: "lg" },
  },
  patterns: {
    app: {
      kind: "layeredGradient",
      layers: [
        { type: "radial", at: "topLeft", color: "rgba(59, 130, 246, 0.18)", size: 30 },
        { type: "radial", at: "topRight", color: "rgba(16, 185, 129, 0.16)", size: 28 },
        { type: "radial", at: "bottom", color: "rgba(168, 85, 247, 0.13)", size: 34 },
        { type: "solid", color: "#f8fafc" },
      ],
    },
    glass: { kind: "glass", tint: "surface", opacity: 0.72, blur: "md", saturation: 1.6 },
    paperLines: { kind: "repeatingLines", base: "surfaceRaised", lineColor: "rgba(148, 163, 184, 0.18)", gap: 24 },
  },
});

export const hardYellowAppearance: UiPackAppearance = mergeAppearances(retroHardAppearance, {
  colors: {
    background: "#eef2f7",
    canvas: "#fff8dc",
    surface: "#fffdf2",
    surfaceMuted: "#fff8db",
    surfaceRaised: "#fff1ad",
    surfaceInverse: "#0f172a",
    text: "#0f172a",
    textMuted: "#475569",
    textSubtle: "#64748b",
    textInverse: "#ffffff",
    border: "#0f172a",
    borderStrong: "#0f172a",
    accent: "#f6d765",
    accentSoft: "#fff1ad",
    accentText: "#0f172a",
    entityAuto: "#eab308",
    selected: "#2563eb",
    danger: "#cf5234",
    dangerSoft: "#fee2e2",
    warning: "#b76b1b",
    warningSoft: "#fff6cf",
    success: "#15803d",
    successSoft: "#dcfce7",
    info: "#2563eb",
    infoSoft: "#dbeafe",
    shadow: "rgba(15, 23, 42, 0.16)",
    overlay: "rgba(15, 23, 42, 0.40)",
  },
  shadows: {
    sm: [shadowLayer(0, 8, 20, 0, "rgba(15, 23, 42, 0.12)")],
    md: [shadowLayer(0, 18, 40, 0, "rgba(15, 23, 42, 0.16)")],
    lg: [shadowLayer(0, 18, 42, 0, "rgba(15, 23, 42, 0.16)")],
    hard: [shadowLayer(8, 8, 0, 0, "rgba(15, 23, 42, 0.18)")],
  },
  patterns: {
    app: { kind: "solid", base: "background" },
    topbar: {
      kind: "layeredGradient",
      layers: [
        { type: "radial", at: "topLeft", color: "rgba(255, 255, 255, 0.34)", size: 24 },
        { type: "solid", color: "#f6d765" },
      ],
    },
  },
});

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  builtinPresetId: "default",
  activePackId: "",
  activePackPresetId: "",
  userOverrides: {},
};

export const BUILTIN_APPEARANCE_PRESETS: Record<UiPackPresetId, UiPackAppearance> = {
  default: defaultAppearance,
  legacyWarm: legacyWarmAppearance,
  hardYellow: hardYellowAppearance,
  retroHard: retroHardAppearance,
  glassPaper: glassPaperAppearance,
};

export const BUILTIN_APPEARANCE_PRESET_OPTIONS: UiPackBuiltinPresetSummary[] = [
  { id: "default", label: "Default", appearance: defaultAppearance },
  { id: "legacyWarm", label: "Legacy Warm", appearance: legacyWarmAppearance },
  { id: "hardYellow", label: "Hard Yellow", appearance: hardYellowAppearance },
];

export const builtInUiPackPresets = BUILTIN_APPEARANCE_PRESETS;

export const DEFAULT_RESOLVED_APPEARANCE: ResolvedAppearanceTheme = {
  ...cloneAppearance(defaultAppearance),
  fontScale: 1,
  source: {
    builtinPresetId: "default",
    activePackId: "",
    activePackPresetId: "default",
  },
};

const colorPropertySchema = { type: "string", pattern: colorValuePattern.source };
const styleSlotPublicSchema = {
  type: "object",
  additionalProperties: true,
  properties: {
    variant: { enum: componentVariantValues },
  },
};

export const uiPackPublicJsonSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://actrl.local/schemas/ui-pack.schema.json",
  title: "ACtrl UI Pack",
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "type", "id"],
  properties: {
    schemaVersion: { enum: [1, 2] },
    type: { const: "actrl-ui-pack" },
    id: { type: "string", pattern: safeIdPattern.source },
    name: { type: "string", minLength: 1 },
    version: { type: "string", minLength: 1 },
    author: { type: "string" },
    preview: { type: "string" },
    minAppVersion: { type: "string" },
    defaultPresetId: { type: "string" },
    compatibility: {
      type: "object",
      additionalProperties: false,
      properties: {
        appearanceSpec: { type: "string" },
      },
    },
    preset: { enum: uiPackPresetIds },
    appearance: {
      type: "object",
      additionalProperties: false,
      properties: appearancePublicSchemaProperties(),
    },
    tokens: {
      type: "object",
      additionalProperties: false,
      properties: appearancePublicSchemaProperties(),
    },
    ...appearancePublicSchemaProperties(),
    surfaces: { type: "object", additionalProperties: styleSlotPublicSchema },
    components: { type: "object", additionalProperties: true },
    states: { type: "object", additionalProperties: styleSlotPublicSchema },
    motion: { type: "object", additionalProperties: true },
    patterns: { type: "object", additionalProperties: true },
    presets: {
      oneOf: [
        {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id"],
            properties: {
              id: { type: "string", minLength: 1 },
              name: { type: "string" },
              appearance: { type: "object", additionalProperties: false, properties: appearancePublicSchemaProperties() },
              overrides: { type: "object", additionalProperties: false, properties: appearancePublicSchemaProperties() },
              ...appearancePublicSchemaProperties(),
            },
          },
        },
        {
          type: "object",
          additionalProperties: false,
          properties: {
            defaultPresetId: { type: "string" },
            presets: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["id"],
                properties: {
                  id: { type: "string", minLength: 1 },
                  name: { type: "string" },
                  appearance: { type: "object", additionalProperties: false, properties: appearancePublicSchemaProperties() },
                  overrides: { type: "object", additionalProperties: false, properties: appearancePublicSchemaProperties() },
                  ...appearancePublicSchemaProperties(),
                },
              },
            },
          },
        },
      ],
    },
  },
} as const;

export function createUiPackAjv(): Ajv2020 {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  return ajv;
}

export function validateUiPackPublicSchema(input: unknown): UiPackSchemaValidationResult {
  const ajv = createUiPackAjv();
  const validate = ajv.compile(uiPackPublicJsonSchema);
  const valid = validate(input);
  return { valid, errors: validate.errors ? [...validate.errors] : [] };
}

export function mergeAppearances(base: UiPackAppearance, override?: UiPackAppearanceInput | null): UiPackAppearance {
  const merged = cloneAppearance(base);
  if (!override) {
    return merged;
  }
  const input = normalizeInputAliases(override);
  assignDefined(merged.colors, input.colors);
  assignDefined(merged.fonts, input.fonts);
  assignDefined(merged.spacing, input.spacing);
  assignDefined(merged.radii, input.radii);
  if (input.borders) {
    for (const [key, value] of Object.entries(input.borders)) {
      if (isBorderToken(key) && value) {
        merged.borders[key] = { ...merged.borders[key], ...value };
      }
    }
  }
  if (input.shadows) {
    for (const [key, value] of Object.entries(input.shadows)) {
      if (isShadowToken(key) && Array.isArray(value)) {
        merged.shadows[key] = value.map((layer) => ({ ...layer }));
      }
    }
  }
  if (input.patterns) {
    for (const [key, value] of Object.entries(input.patterns)) {
      if (value) {
        merged.patterns[key] = { ...merged.patterns[key], ...value } as UiPackPattern;
      }
    }
  }
  if (input.surfaces) {
    for (const [key, value] of Object.entries(input.surfaces)) {
      merged.surfaces[key] = { ...merged.surfaces[key], ...value };
    }
  }
  if (input.components) {
    for (const [key, value] of Object.entries(input.components)) {
      if (typeof value === "string" || value === undefined) {
        merged.components[key] = value;
      } else {
        merged.components[key] = { ...(isPlainObject(merged.components[key]) ? merged.components[key] as UiPackComponentStyle : {}), ...value };
      }
    }
  }
  if (input.states) {
    for (const [key, value] of Object.entries(input.states)) {
      merged.states[key] = { ...merged.states[key], ...value };
    }
  }
  assignDefined(merged.motion, input.motion);
  if (input.density) {
    merged.density = input.density;
  }
  return merged;
}

export function normalizeUiPack(input: unknown, base: UiPackAppearance = defaultAppearance): NormalizeUiPackResult {
  const diagnostics: UiPackDiagnostic[] = [];
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic("$", "invalid_manifest", "UI pack must be a JSON object.", "error"));
    return { manifest: null, appearance: cloneAppearance(base), presets: [], diagnostics };
  }

  const manifest: UiPackManifest = {
    id: readString(input.id, "$.id", diagnostics) ?? "invalid",
  };
  if (typeof manifest.id === "string" && !safeIdPattern.test(manifest.id)) {
    diagnostics.push(diagnostic("$.id", "invalid_token", "Token value is not allowed.", "error"));
  }

  const schemaVersion = input.schemaVersion === 1 || input.schemaVersion === 2 ? input.schemaVersion : undefined;
  if (schemaVersion) {
    manifest.schemaVersion = schemaVersion;
  } else if (input.schemaVersion !== undefined) {
    diagnostics.push(diagnostic("$.schemaVersion", "invalid_token", "Token value is not allowed.", "error"));
  }

  if (input.type === "actrl-ui-pack") {
    manifest.type = "actrl-ui-pack";
  } else if (input.type !== undefined) {
    diagnostics.push(diagnostic("$.type", "invalid_token", "Token value is not allowed.", "error"));
  }

  for (const key of ["name", "version", "author", "preview", "minAppVersion", "defaultPresetId"] as const) {
    const value = readOptionalString(input[key], `$.${key}`, diagnostics);
    if (value !== undefined) {
      manifest[key] = value;
    }
  }
  if (isPlainObject(input.compatibility)) {
    const appearanceSpec = readOptionalString(input.compatibility.appearanceSpec, "$.compatibility.appearanceSpec", diagnostics);
    if (appearanceSpec !== undefined) {
      manifest.compatibility = { appearanceSpec };
    }
  }

  const preset = readEnum(input.preset, uiPackPresetIds, "$.preset", diagnostics, true);
  if (preset !== undefined) {
    manifest.preset = preset;
  }

  let appearance = cloneAppearance(preset ? BUILTIN_APPEARANCE_PRESETS[preset] : base);
  appearance = normalizeAppearanceInput(input.appearance, appearance, "$.appearance", diagnostics, true);
  appearance = normalizeAppearanceInput(extractInlineAppearanceInput(input), appearance, "$", diagnostics, true);
  const presets = normalizePresetList(input.presets, "$.presets", diagnostics);

  return { manifest, appearance, presets, diagnostics };
}

export function normalizeAppearanceSettings(value: unknown): NormalizeAppearanceSettingsResult {
  const diagnostics: UiPackDiagnostic[] = [];
  const settings: AppearanceSettings = {
    builtinPresetId: DEFAULT_APPEARANCE_SETTINGS.builtinPresetId,
    activePackId: DEFAULT_APPEARANCE_SETTINGS.activePackId,
    activePackPresetId: DEFAULT_APPEARANCE_SETTINGS.activePackPresetId,
    userOverrides: {},
  };
  if (value === undefined || value === null) {
    return { settings, diagnostics };
  }
  if (!isPlainObject(value)) {
    diagnostics.push(diagnostic("$", "invalid_settings", "Appearance settings must be a JSON object.", "warning"));
    return { settings, diagnostics };
  }

  const builtinPresetId = readEnum(value.builtinPresetId, uiPackPresetIds, "$.builtinPresetId", diagnostics, true);
  if (builtinPresetId !== undefined) {
    settings.builtinPresetId = builtinPresetId;
  }
  const activePackId = readOptionalString(value.activePackId, "$.activePackId", diagnostics);
  if (activePackId !== undefined) {
    settings.activePackId = activePackId;
  }
  const activePackPresetId = readOptionalString(value.activePackPresetId, "$.activePackPresetId", diagnostics);
  if (activePackPresetId !== undefined) {
    settings.activePackPresetId = activePackPresetId;
  }
  if (value.userOverrides !== undefined) {
    if (isPlainObject(value.userOverrides)) {
      const density = readEnum(value.userOverrides.density, densityValues, "$.userOverrides.density", diagnostics, true);
      if (density !== undefined) {
        settings.userOverrides.density = density;
      }
      const fontScale = readScale(value.userOverrides.fontScale, "$.userOverrides.fontScale", diagnostics, 0.75, 1.5);
      if (fontScale !== undefined) {
        settings.userOverrides.fontScale = fontScale;
      }
      const radiusScale = readRadiusScale(value.userOverrides.radiusScale, "$.userOverrides.radiusScale", diagnostics);
      if (radiusScale !== undefined) {
        settings.userOverrides.radiusScale = radiusScale;
      }
      reportUnknownKeys(value.userOverrides, ["density", "fontScale", "radiusScale"], "$.userOverrides", diagnostics);
    } else {
      diagnostics.push(diagnostic("$.userOverrides", "invalid_settings", "Appearance settings must be a JSON object.", "warning"));
    }
  }
  reportUnknownKeys(value, ["builtinPresetId", "activePackId", "activePackPresetId", "userOverrides"], "$", diagnostics);
  return { settings, diagnostics };
}

export function resolveAppearance(input: unknown = DEFAULT_APPEARANCE_SETTINGS): ResolveAppearanceResult {
  const diagnostics: UiPackDiagnostic[] = [];
  const settingsInput = isPlainObject(input) && "settings" in input ? input.settings : input;
  const installedPacks: InstalledUiPackSummary[] = isPlainObject(input) && Array.isArray(input.installedPacks) ? input.installedPacks as InstalledUiPackSummary[] : [];
  const settingsResult = normalizeAppearanceSettings(settingsInput);
  diagnostics.push(...settingsResult.diagnostics);

  const settings = settingsResult.settings;
  const builtinPresetId = readEnum(settings.builtinPresetId, uiPackPresetIds, "$.builtinPresetId", diagnostics, true) ?? "default";
  let theme = cloneAppearance(BUILTIN_APPEARANCE_PRESETS[builtinPresetId]);
  let activePackPresetId: string = builtinPresetId;

  if (settings.activePackId !== "") {
    const pack = installedPacks.find((item) => item.id === settings.activePackId);
    if (pack) {
      theme = normalizeAppearanceInput(pack.appearance, theme, "$.installedPacks[].appearance", diagnostics, true);
      const selectedPresetId = settings.activePackPresetId || pack.defaultPresetId || pack.presetId || "";
      const selectedPreset = selectedPresetId ? pack.presets?.find((preset) => preset.id === selectedPresetId) : undefined;
      if (selectedPreset) {
        theme = normalizeAppearanceInput(selectedPreset.appearance, theme, "$.installedPacks[].presets[]", diagnostics, true);
        activePackPresetId = selectedPreset.id;
      } else if (selectedPresetId) {
        const builtinPackPresetId = readEnum(selectedPresetId, uiPackPresetIds, "$.activePackPresetId", diagnostics, true);
        if (builtinPackPresetId !== undefined) {
          theme = mergeAppearances(BUILTIN_APPEARANCE_PRESETS[builtinPackPresetId], pack.appearance);
          activePackPresetId = builtinPackPresetId;
        }
      }
    } else {
      diagnostics.push(diagnostic("$.activePackId", "unknown_pack", "Active UI pack is not installed.", "warning"));
    }
  }

  if (settings.activePackId === "" && settings.activePackPresetId !== "") {
    const presetId = readEnum(settings.activePackPresetId, uiPackPresetIds, "$.activePackPresetId", diagnostics, true);
    if (presetId !== undefined) {
      theme = cloneAppearance(BUILTIN_APPEARANCE_PRESETS[presetId]);
      activePackPresetId = presetId;
    }
  }

  if (settings.userOverrides.density !== undefined) {
    const density = readEnum(settings.userOverrides.density, densityValues, "$.userOverrides.density", diagnostics, true);
    if (density !== undefined) {
      theme.density = density;
    }
  }

  return {
    settings,
    theme: {
      ...cloneAppearance(theme),
      fontScale: settings.userOverrides.fontScale ?? theme.fonts.scale ?? 1,
      radiusScale: settings.userOverrides.radiusScale,
      source: {
        builtinPresetId,
        activePackId: settings.activePackId,
        activePackPresetId,
      },
    },
    diagnostics,
  };
}

export function normalizeAppearanceInput(
  input: unknown,
  base: UiPackAppearance = defaultAppearance,
  path = "$.appearance",
  diagnostics: UiPackDiagnostic[] = [],
  optional = false,
): UiPackAppearance {
  const normalized = cloneAppearance(base);
  if (input === undefined && optional) {
    return normalized;
  }
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic(path, "invalid_appearance", "Appearance must be a JSON object.", "warning"));
    return normalized;
  }

  const aliased = normalizeInputAliases(input as UiPackAppearanceInput);
  applyColorSection(normalized.colors, aliased.colors, `${path}.colors`, diagnostics);
  applyEnumSection(normalized.fonts, aliased.fonts, `${path}.fonts`, diagnostics, {
    body: fontFamilyValues,
    mono: fontFamilyValues,
    display: fontFamilyValues,
    size: fontSizeValues,
  });
  const fontScale = readScale(aliased.fonts?.scale, `${path}.fonts.scale`, diagnostics, 0.75, 1.5);
  if (fontScale !== undefined) {
    normalized.fonts.scale = fontScale;
  }
  applyEnumSection(normalized.spacing, aliased.spacing, `${path}.spacing`, diagnostics, {
    scale: spacingScaleValues,
    controlHeight: controlHeightValues,
    pagePadding: pagePaddingValues,
    sectionGap: spacingScaleValues,
    itemGap: spacingScaleValues,
  });
  applyEnumSection(normalized.radii, aliased.radii, `${path}.radii`, diagnostics, {
    surface: radiusValues,
    control: radiusValues,
    pill: radiusValues,
    card: radiusValues,
    modal: radiusValues,
  });
  applyBorderSection(normalized.borders, aliased.borders, `${path}.borders`, diagnostics);
  applyShadowSection(normalized.shadows, aliased.shadows, `${path}.shadows`, diagnostics);
  applyPatternSection(normalized.patterns, aliased.patterns, `${path}.patterns`, diagnostics);
  applyStyleSection(normalized.surfaces, aliased.surfaces, `${path}.surfaces`, diagnostics, false);
  applyComponentSection(normalized.components, aliased.components, `${path}.components`, diagnostics);
  applyStyleSection(normalized.states, aliased.states, `${path}.states`, diagnostics, false);
  applyMotionSection(normalized.motion, aliased.motion, `${path}.motion`, diagnostics);
  const density = readEnum(aliased.density, densityValues, `${path}.density`, diagnostics, true);
  if (density !== undefined) {
    normalized.density = density;
  }
  reportUnknownKeys(input, [
    "colors",
    "fonts",
    "typography",
    "spacing",
    "radii",
    "radius",
    "borders",
    "border",
    "shadows",
    "shadow",
    "patterns",
    "surfaces",
    "components",
    "states",
    "motion",
    "density",
  ], path, diagnostics);
  return normalized;
}

export function normalizePresetList(input: unknown, path: string, diagnostics: UiPackDiagnostic[] = []): UiPackPresetSummary[] {
  if (input === undefined) {
    return [];
  }
  const rawPresets = Array.isArray(input) ? input : isPlainObject(input) && Array.isArray(input.presets) ? input.presets : [];
  if (!rawPresets.length) {
    if (!Array.isArray(input) && !(isPlainObject(input) && Array.isArray(input.presets))) {
      diagnostics.push(diagnostic(path, "invalid_section", "Section must be a JSON object.", "warning"));
    }
    return [];
  }
  const presets: UiPackPresetSummary[] = [];
  for (const [index, rawPreset] of rawPresets.entries()) {
    const presetPath = `${path}[${index}]`;
    if (!isPlainObject(rawPreset)) {
      diagnostics.push(diagnostic(presetPath, "invalid_section", "Section must be a JSON object.", "warning"));
      continue;
    }
    const id = readOptionalString(rawPreset.id, `${presetPath}.id`, diagnostics);
    if (!id) {
      continue;
    }
    const name = readOptionalString(rawPreset.name, `${presetPath}.name`, diagnostics);
    const appearance = extractPresetAppearance(rawPreset);
    presets.push({ id, name, appearance });
  }
  return presets;
}

export function appearanceToCssVariables(appearance: UiPackAppearance | ResolvedAppearanceTheme): Record<string, string> {
  const fontScale = "fontScale" in appearance ? appearance.fontScale : appearance.fonts.scale;
  const radiusOverride = "radiusScale" in appearance ? appearance.radiusScale : undefined;
  const surfaceRadius = radiusOverride === undefined ? radiusCssValue(appearance.radii.surface) : radiusOverrideCssValue(radiusOverride);
  const controlRadius = radiusOverride === undefined ? radiusCssValue(appearance.radii.control) : radiusOverrideCssValue(radiusOverride);
  const modalRadius = radiusOverride === undefined ? radiusCssValue(appearance.radii.modal) : radiusOverrideCssValue(radiusOverride);
  const cardRadius = radiusOverride === undefined ? radiusCssValue(appearance.radii.card) : radiusOverrideCssValue(radiusOverride);
  const button = componentStyle(appearance, "button");
  const buttonPrimary = componentStyle(appearance, "button.primary");
  const buttonSecondary = componentStyle(appearance, "button.secondary");
  const buttonGhost = componentStyle(appearance, "button.ghost");
  const buttonDestructive = componentStyle(appearance, "button.destructive");
  const iconButton = componentStyle(appearance, "iconButton");
  const input = componentStyle(appearance, "input");
  const dialog = componentStyle(appearance, "dialog");
  const contextMenu = componentStyle(appearance, "contextMenu");
  const progress = componentStyle(appearance, "progress");
  const tabs = componentStyle(appearance, "tabs");
  const table = componentStyle(appearance, "table");
  const toast = componentStyle(appearance, "toast");
  const tooltip = componentStyle(appearance, "tooltip");
  const badge = componentStyle(appearance, "badge");
  const skeleton = componentStyle(appearance, "skeleton");
  const tree = componentStyle(appearance, "tree");
  const recordCard = componentStyle(appearance, "recordCard");

  return {
    "--actrl-color-background": appearance.colors.background,
    "--actrl-color-canvas": appearance.colors.canvas,
    "--actrl-color-surface": appearance.colors.surface,
    "--actrl-color-surface-muted": appearance.colors.surfaceMuted,
    "--actrl-color-surface-raised": appearance.colors.surfaceRaised,
    "--actrl-color-surface-inverse": appearance.colors.surfaceInverse,
    "--actrl-color-text": appearance.colors.text,
    "--actrl-color-text-muted": appearance.colors.textMuted,
    "--actrl-color-text-subtle": appearance.colors.textSubtle,
    "--actrl-color-text-inverse": appearance.colors.textInverse,
    "--actrl-color-border": resolveColorReference(appearance, appearance.colors.border),
    "--actrl-color-border-strong": resolveColorReference(appearance, appearance.colors.borderStrong),
    "--actrl-color-accent": appearance.colors.accent,
    "--actrl-color-accent-soft": appearance.colors.accentSoft,
    "--actrl-color-accent-text": appearance.colors.accentText,
    "--actrl-color-entity-auto": appearance.colors.entityAuto,
    "--actrl-color-selected": appearance.colors.selected,
    "--actrl-color-danger": appearance.colors.danger,
    "--actrl-color-danger-soft": appearance.colors.dangerSoft,
    "--actrl-color-warning": appearance.colors.warning,
    "--actrl-color-warning-soft": appearance.colors.warningSoft,
    "--actrl-color-success": appearance.colors.success,
    "--actrl-color-success-soft": appearance.colors.successSoft,
    "--actrl-color-info": appearance.colors.info,
    "--actrl-color-info-soft": appearance.colors.infoSoft,
    "--actrl-color-shadow": appearance.colors.shadow,
    "--actrl-color-overlay": appearance.colors.overlay,
    "--actrl-font-body": fontFamilyCssValues[appearance.fonts.body],
    "--actrl-font-mono": fontFamilyCssValues[appearance.fonts.mono],
    "--actrl-font-display": fontFamilyCssValues[appearance.fonts.display],
    "--actrl-font-size-base": scalePx(fontSizeCssValues[appearance.fonts.size], fontScale),
    "--actrl-spacing-unit": spacingScaleCssValues[appearance.spacing.scale],
    "--actrl-control-height": controlHeightCssValues[appearance.spacing.controlHeight],
    "--actrl-page-padding": pagePaddingCssValues[appearance.spacing.pagePadding],
    "--actrl-section-gap": spacingScaleCssValues[appearance.spacing.sectionGap],
    "--actrl-item-gap": spacingScaleCssValues[appearance.spacing.itemGap],
    "--actrl-radius-surface": surfaceRadius,
    "--actrl-radius-control": controlRadius,
    "--actrl-radius-modal": modalRadius,
    "--actrl-radius-card": cardRadius,
    "--actrl-radius-pill": radiusCssValue(appearance.radii.pill),
    "--actrl-border-width": `${appearance.borders.hairline.width}px`,
    "--actrl-border-width-strong": `${appearance.borders.strong.width}px`,
    "--actrl-border-width-heavy": `${appearance.borders.heavy.width}px`,
    "--actrl-shadow-surface": shadowCssValue(appearance, appearance.shadows.sm),
    "--actrl-shadow-popover": shadowCssValue(appearance, appearance.shadows.md),
    "--actrl-shadow-dialog": shadowCssValue(appearance, appearance.shadows.lg),
    "--actrl-shadow-hard": shadowCssValue(appearance, appearance.shadows.hard),
    "--actrl-density": densityCssValues[appearance.density],
    "--actrl-sidebar-width": sidebarWidthCssValues[appearance.components.sidebarWidth],
    "--actrl-sidebar-collapsed-width": collapsedWidthCssValues[appearance.components.collapsedSidebarWidth],
    "--actrl-records-view": String(appearance.components.recordsView),
    "--actrl-media-aspect": mediaAspectCssValues[appearance.components.mediaAspect],
    "--actrl-table-density": String(appearance.components.tableDensity),
    "--actrl-app-bg": patternCssValue(appearance, "app"),
    "--actrl-surface-bg": fillCssValue(appearance, "surface"),
    "--actrl-panel-bg": fillCssValue(appearance, "surfaceMuted"),
    "--actrl-pane-bg": fillCssValue(appearance, surfaceStyle(appearance, "workspace.pane").fill ?? "surfaceMuted"),
    "--actrl-dialog-bg": fillCssValue(appearance, dialog.fill ?? "surface"),
    "--actrl-dialog-shadow": shadowTokenCssValue(appearance, dialog.shadow ?? "lg"),
    "--actrl-dialog-border": borderCssValue(appearance, dialog.border ?? "hairline"),
    "--actrl-menu-bg": fillCssValue(appearance, contextMenu.fill ?? "surface"),
    "--actrl-menu-shadow": shadowTokenCssValue(appearance, contextMenu.shadow ?? "md"),
    "--actrl-menu-border": borderCssValue(appearance, contextMenu.border ?? "hairline"),
    "--actrl-button-bg": fillCssValue(appearance, button.fill ?? "surface"),
    "--actrl-button-fg": fillCssValue(appearance, button.text ?? "text"),
    "--actrl-button-border": borderCssValue(appearance, button.border ?? "hairline"),
    "--actrl-button-shadow": shadowTokenCssValue(appearance, button.shadow ?? "none"),
    "--actrl-button-hover-bg": fillCssValue(appearance, button.states?.hover?.fill ?? appearance.states.hover.fill ?? "accentSoft"),
    "--actrl-button-primary-bg": fillCssValue(appearance, buttonPrimary.fill ?? "accent"),
    "--actrl-button-primary-fg": fillCssValue(appearance, buttonPrimary.text ?? "accentText"),
    "--actrl-button-primary-border": borderCssValue(appearance, buttonPrimary.border ?? "transparent"),
    "--actrl-button-primary-hover-bg": fillCssValue(appearance, buttonPrimary.states?.hover?.fill ?? "selected"),
    "--actrl-button-secondary-bg": fillCssValue(appearance, buttonSecondary.fill ?? "surface"),
    "--actrl-button-secondary-fg": fillCssValue(appearance, buttonSecondary.text ?? "text"),
    "--actrl-button-secondary-border": borderCssValue(appearance, buttonSecondary.border ?? "hairline"),
    "--actrl-button-secondary-hover-bg": fillCssValue(appearance, buttonSecondary.states?.hover?.fill ?? appearance.states.hover.fill ?? "accentSoft"),
    "--actrl-button-ghost-bg": fillCssValue(appearance, buttonGhost.fill ?? "rgba(255, 255, 255, 0)"),
    "--actrl-button-ghost-fg": fillCssValue(appearance, buttonGhost.text ?? "textMuted"),
    "--actrl-button-ghost-hover-bg": fillCssValue(appearance, buttonGhost.states?.hover?.fill ?? appearance.states.hover.fill ?? "accentSoft"),
    "--actrl-button-ghost-hover-fg": fillCssValue(appearance, buttonGhost.states?.hover?.text ?? "text"),
    "--actrl-button-destructive-bg": fillCssValue(appearance, buttonDestructive.fill ?? "danger"),
    "--actrl-button-destructive-fg": fillCssValue(appearance, buttonDestructive.text ?? "textInverse"),
    "--actrl-button-destructive-hover-bg": fillCssValue(appearance, buttonDestructive.states?.hover?.fill ?? "danger"),
    "--actrl-button-disabled-bg": fillCssValue(appearance, appearance.states.disabled.fill ?? "surfaceMuted"),
    "--actrl-button-disabled-fg": fillCssValue(appearance, appearance.states.disabled.text ?? "textSubtle"),
    "--actrl-icon-button-bg": fillCssValue(appearance, iconButton.fill ?? "surface"),
    "--actrl-icon-button-fg": fillCssValue(appearance, iconButton.text ?? "textMuted"),
    "--actrl-input-bg": fillCssValue(appearance, input.fill ?? "surface"),
    "--actrl-input-fg": fillCssValue(appearance, input.text ?? "text"),
    "--actrl-input-placeholder": fillCssValue(appearance, input.mutedText ?? "textSubtle"),
    "--actrl-input-border": borderCssValue(appearance, input.border ?? "hairline"),
    "--actrl-input-focus-border": resolveColorReference(appearance, appearance.states.focusVisible.border ?? appearance.states.focusVisible.ring ?? "selected"),
    "--actrl-input-focus-ring": fillCssValue(appearance, appearance.states.focusVisible.ring ?? "selected"),
    "--actrl-input-error": appearance.colors.danger,
    "--actrl-input-error-soft": appearance.colors.dangerSoft,
    "--actrl-input-disabled-bg": fillCssValue(appearance, appearance.states.disabled.fill ?? "surfaceMuted"),
    "--actrl-input-disabled-fg": fillCssValue(appearance, appearance.states.disabled.text ?? "textSubtle"),
    "--actrl-progress-track": fillCssValue(appearance, "surfaceMuted"),
    "--actrl-progress-fill": fillCssValue(appearance, progress.fill ?? "accent"),
    "--actrl-progress-success-fill": appearance.colors.success,
    "--actrl-progress-error-fill": appearance.colors.danger,
    "--actrl-tabs-bg": fillCssValue(appearance, tabs.fill ?? "surfaceMuted"),
    "--actrl-tabs-active-bg": fillCssValue(appearance, tabs.states?.selected?.fill ?? "surface"),
    "--actrl-tabs-active-fg": fillCssValue(appearance, tabs.states?.selected?.text ?? "text"),
    "--actrl-tabs-fg": fillCssValue(appearance, tabs.text ?? "textMuted"),
    "--actrl-tabs-hover-bg": fillCssValue(appearance, tabs.states?.hover?.fill ?? appearance.states.hover.fill ?? "accentSoft"),
    "--actrl-table-bg": fillCssValue(appearance, table.fill ?? "surface"),
    "--actrl-table-fg": fillCssValue(appearance, table.text ?? "textMuted"),
    "--actrl-table-head-bg": fillCssValue(appearance, table.states?.selected?.fill ?? "surfaceMuted"),
    "--actrl-table-head-fg": fillCssValue(appearance, table.mutedText ?? "textSubtle"),
    "--actrl-table-border": borderCssValue(appearance, table.border ?? "hairline"),
    "--actrl-toast-bg": fillCssValue(appearance, toast.fill ?? "surface"),
    "--actrl-toast-fg": fillCssValue(appearance, toast.text ?? "text"),
    "--actrl-toast-border": borderCssValue(appearance, toast.border ?? "hairline"),
    "--actrl-toast-shadow": shadowTokenCssValue(appearance, toast.shadow ?? "md"),
    "--actrl-tooltip-bg": fillCssValue(appearance, tooltip.fill ?? "surfaceInverse"),
    "--actrl-tooltip-fg": fillCssValue(appearance, tooltip.text ?? "textInverse"),
    "--actrl-tooltip-shadow": shadowTokenCssValue(appearance, tooltip.shadow ?? "md"),
    "--actrl-badge-bg": fillCssValue(appearance, badge.fill ?? "surfaceMuted"),
    "--actrl-badge-fg": fillCssValue(appearance, badge.text ?? "textMuted"),
    "--actrl-badge-border": borderCssValue(appearance, badge.border ?? "hairline"),
    "--actrl-skeleton-bg": fillCssValue(appearance, skeleton.fill ?? "surfaceMuted"),
    "--actrl-skeleton-border": borderCssValue(appearance, skeleton.border ?? "hairline"),
    "--actrl-tree-bg": fillCssValue(appearance, tree.fill ?? "surfaceMuted"),
    "--actrl-card-bg": fillCssValue(appearance, recordCard.fill ?? "surfaceInverse"),
    "--actrl-card-fg": fillCssValue(appearance, recordCard.text ?? "textInverse"),
    "--actrl-entity-auto-color": appearance.colors.entityAuto,
    "--actrl-state-hover-bg": fillCssValue(appearance, appearance.states.hover.fill ?? "accentSoft"),
    "--actrl-state-selected-bg": fillCssValue(appearance, appearance.states.selected.fill ?? "accentSoft"),
    "--actrl-state-focus-ring": fillCssValue(appearance, appearance.states.focusVisible.ring ?? "selected"),
    "--actrl-motion-duration": durationCssValues[appearance.motion.duration],
    "--actrl-motion-easing": easingCssValues[appearance.motion.easing],
    "--app-bg": patternCssValue(appearance, "app"),
    "--surface": fillCssValue(appearance, "surface"),
    "--panel": fillCssValue(appearance, "surfaceMuted"),
    "--panel-strong": fillCssValue(appearance, "surfaceRaised"),
    "--pane-bg": fillCssValue(appearance, surfaceStyle(appearance, "workspace.pane").fill ?? "surfaceMuted"),
    "--pane-bg-strong": fillCssValue(appearance, "surfaceMuted"),
    "--canvas-bg": fillCssValue(appearance, "canvas"),
    "--line": resolveColorReference(appearance, appearance.colors.border),
    "--ink": appearance.colors.text,
    "--muted": appearance.colors.textMuted,
    "--accent": appearance.colors.accent,
    "--danger": appearance.colors.danger,
  };
}

function appearancePublicSchemaProperties() {
  return {
    colors: {
      type: "object",
      additionalProperties: false,
      properties: Object.fromEntries(colorTokenKeys.map((key) => [key, colorPropertySchema])),
    },
    fonts: { type: "object", additionalProperties: true },
    typography: { type: "object", additionalProperties: true },
    spacing: { type: "object", additionalProperties: true },
    radii: { type: "object", additionalProperties: true },
    radius: { type: "object", additionalProperties: true },
    borders: { type: "object", additionalProperties: true },
    border: { type: "object", additionalProperties: true },
    shadows: { type: "object", additionalProperties: true },
    shadow: { type: "object", additionalProperties: true },
    patterns: { type: "object", additionalProperties: true },
    surfaces: { type: "object", additionalProperties: styleSlotPublicSchema },
    components: { type: "object", additionalProperties: true },
    states: { type: "object", additionalProperties: styleSlotPublicSchema },
    motion: { type: "object", additionalProperties: true },
    density: { enum: densityValues },
  };
}

function cloneAppearance(appearance: UiPackAppearance): UiPackAppearance {
  return {
    colors: { ...appearance.colors },
    fonts: { ...appearance.fonts },
    spacing: { ...appearance.spacing },
    radii: { ...appearance.radii },
    borders: cloneRecord(appearance.borders),
    shadows: Object.fromEntries(Object.entries(appearance.shadows).map(([key, layers]) => [key, layers.map((layer) => ({ ...layer }))])) as UiPackShadows,
    patterns: cloneRecord(appearance.patterns),
    surfaces: cloneRecord(appearance.surfaces),
    components: cloneRecord(appearance.components) as UiPackComponents,
    states: cloneRecord(appearance.states),
    motion: { ...appearance.motion },
    density: appearance.density,
  };
}

function cloneRecord<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, isPlainObject(value) ? { ...value } : value]));
}

function normalizeInputAliases(input: UiPackAppearanceInput): UiPackAppearanceInput {
  return {
    ...input,
    fonts: input.fonts ?? input.typography,
    radii: input.radii ?? input.radius,
    borders: input.borders ?? input.border,
    shadows: input.shadows ?? input.shadow,
  };
}

function extractInlineAppearanceInput(input: Record<string, unknown>): UiPackAppearanceInput {
  return {
    ...(isPlainObject(input.tokens) ? input.tokens : {}),
    surfaces: isPlainObject(input.surfaces) ? input.surfaces as Record<string, UiPackSurfaceStyle> : undefined,
    components: isPlainObject(input.components) ? input.components as Partial<UiPackComponents> : undefined,
    states: isPlainObject(input.states) ? input.states as Record<string, UiPackStateStyle> : undefined,
    motion: isPlainObject(input.motion) ? input.motion as Partial<UiPackMotion> : undefined,
    patterns: isPlainObject(input.patterns) ? input.patterns as Record<string, Partial<UiPackPattern>> : undefined,
  };
}

function extractPresetAppearance(input: Record<string, unknown>): UiPackAppearanceInput {
  const overrides = isPlainObject(input.overrides) ? input.overrides : input;
  return {
    ...(isPlainObject(overrides.tokens) ? overrides.tokens : {}),
    ...(isPlainObject(overrides.appearance) ? overrides.appearance : {}),
    surfaces: isPlainObject(overrides.surfaces) ? overrides.surfaces as Record<string, UiPackSurfaceStyle> : undefined,
    components: isPlainObject(overrides.components) ? overrides.components as Partial<UiPackComponents> : undefined,
    states: isPlainObject(overrides.states) ? overrides.states as Record<string, UiPackStateStyle> : undefined,
    motion: isPlainObject(overrides.motion) ? overrides.motion as Partial<UiPackMotion> : undefined,
    patterns: isPlainObject(overrides.patterns) ? overrides.patterns as Record<string, Partial<UiPackPattern>> : undefined,
  };
}

function assignDefined<T extends object>(target: T, input: Partial<T> | undefined): void {
  if (!input) {
    return;
  }
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      (target as Record<string, unknown>)[key] = value;
    }
  }
}

function applyColorSection(target: UiPackColors, input: unknown, path: string, diagnostics: UiPackDiagnostic[]): void {
  if (input === undefined) {
    return;
  }
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic(path, "invalid_section", "Section must be a JSON object.", "warning"));
    return;
  }
  for (const key of colorTokenKeys) {
    const value = input[key];
    if (value === undefined) {
      continue;
    }
    if (typeof value === "string" && colorValuePattern.test(value)) {
      target[key] = value;
    } else {
      diagnostics.push(diagnostic(`${path}.${key}`, "invalid_token", "Token value is not allowed.", "warning"));
    }
  }
  reportUnknownKeys(input, [...colorTokenKeys], path, diagnostics);
}

function applyEnumSection<T extends object>(
  target: T,
  input: unknown,
  path: string,
  diagnostics: UiPackDiagnostic[],
  enums: { [K in keyof T]?: readonly string[] },
): void {
  if (input === undefined) {
    return;
  }
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic(path, "invalid_section", "Section must be a JSON object.", "warning"));
    return;
  }
  for (const key of Object.keys(enums) as Array<keyof T>) {
    const value = input[key as string];
    if (value === undefined) {
      continue;
    }
    const allowed = enums[key];
    if (typeof value === "string" && allowed?.includes(value)) {
      target[key] = value as T[typeof key];
    } else {
      diagnostics.push(diagnostic(`${path}.${String(key)}`, "invalid_token", "Token value is not allowed.", "warning"));
    }
  }
  reportUnknownKeys(input, Object.keys(enums), path, diagnostics, ["scale"]);
}

function applyBorderSection(target: Record<BorderToken, UiPackBorder>, input: unknown, path: string, diagnostics: UiPackDiagnostic[]): void {
  if (input === undefined) {
    return;
  }
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic(path, "invalid_section", "Section must be a JSON object.", "warning"));
    return;
  }
  for (const key of Object.keys(input)) {
    if (!isBorderToken(key)) {
      diagnostics.push(diagnostic(`${path}.${key}`, "unknown_token", "Token is not part of the public UI pack format.", "warning"));
      continue;
    }
    const value = input[key];
    if (!isPlainObject(value)) {
      diagnostics.push(diagnostic(`${path}.${key}`, "invalid_section", "Section must be a JSON object.", "warning"));
      continue;
    }
    const next = { ...target[key] };
    const width = readScale(value.width, `${path}.${key}.width`, diagnostics, 0, 8);
    const style = readEnum(value.style, borderStyleValues, `${path}.${key}.style`, diagnostics, true);
    const color = readColorOrReference(value.color, `${path}.${key}.color`, diagnostics);
    if (width !== undefined) next.width = width;
    if (style !== undefined) next.style = style;
    if (color !== undefined) next.color = color;
    target[key] = next;
  }
}

function applyShadowSection(target: UiPackShadows, input: unknown, path: string, diagnostics: UiPackDiagnostic[]): void {
  if (input === undefined) {
    return;
  }
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic(path, "invalid_section", "Section must be a JSON object.", "warning"));
    return;
  }
  for (const key of Object.keys(input)) {
    if (!isShadowToken(key)) {
      diagnostics.push(diagnostic(`${path}.${key}`, "unknown_token", "Token is not part of the public UI pack format.", "warning"));
      continue;
    }
    const value = input[key];
    if (!Array.isArray(value)) {
      diagnostics.push(diagnostic(`${path}.${key}`, "invalid_section", "Section must be a JSON object.", "warning"));
      continue;
    }
    const layers: UiPackShadowLayer[] = [];
    value.forEach((layer, index) => {
      if (!isPlainObject(layer)) {
        diagnostics.push(diagnostic(`${path}.${key}[${index}]`, "invalid_section", "Section must be a JSON object.", "warning"));
        return;
      }
      const x = readScale(layer.x, `${path}.${key}[${index}].x`, diagnostics, -64, 64);
      const y = readScale(layer.y, `${path}.${key}[${index}].y`, diagnostics, -64, 64);
      const blur = readScale(layer.blur, `${path}.${key}[${index}].blur`, diagnostics, 0, 120);
      const spread = readScale(layer.spread, `${path}.${key}[${index}].spread`, diagnostics, -32, 32);
      const color = readColorOrReference(layer.color, `${path}.${key}[${index}].color`, diagnostics);
      if (x !== undefined && y !== undefined && blur !== undefined && spread !== undefined && color !== undefined) {
        layers.push({ inset: layer.inset === true || undefined, x, y, blur, spread, color });
      }
    });
    target[key] = layers;
  }
}

function applyPatternSection(target: Record<string, UiPackPattern>, input: unknown, path: string, diagnostics: UiPackDiagnostic[]): void {
  if (input === undefined) {
    return;
  }
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic(path, "invalid_section", "Section must be a JSON object.", "warning"));
    return;
  }
  for (const [key, value] of Object.entries(input)) {
    if (!isPlainObject(value)) {
      diagnostics.push(diagnostic(`${path}.${key}`, "invalid_section", "Section must be a JSON object.", "warning"));
      continue;
    }
    const kind = readEnum(value.kind, patternKindValues, `${path}.${key}.kind`, diagnostics, true);
    if (kind === undefined) {
      continue;
    }
    target[key] = { ...target[key], ...value, kind } as UiPackPattern;
  }
}

function applyStyleSection<T extends UiPackSurfaceStyle | UiPackStateStyle>(
  target: Record<string, T>,
  input: unknown,
  path: string,
  diagnostics: UiPackDiagnostic[],
  componentStyle: boolean,
): void {
  if (input === undefined) {
    return;
  }
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic(path, "invalid_section", "Section must be a JSON object.", "warning"));
    return;
  }
  for (const [key, value] of Object.entries(input)) {
    if (!isPlainObject(value)) {
      diagnostics.push(diagnostic(`${path}.${key}`, "invalid_section", "Section must be a JSON object.", "warning"));
      continue;
    }
    const normalized = normalizeStyleSlot(value, `${path}.${key}`, diagnostics, componentStyle);
    target[key] = { ...target[key], ...normalized };
  }
}

function applyComponentSection(target: UiPackComponents, input: unknown, path: string, diagnostics: UiPackDiagnostic[]): void {
  if (input === undefined) {
    return;
  }
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic(path, "invalid_section", "Section must be a JSON object.", "warning"));
    return;
  }
  const sidebarWidth = readEnum(input.sidebarWidth, sidebarWidthValues, `${path}.sidebarWidth`, diagnostics, true);
  const collapsedSidebarWidth = readEnum(input.collapsedSidebarWidth, collapsedWidthValues, `${path}.collapsedSidebarWidth`, diagnostics, true);
  const recordsView = readEnum(input.recordsView, recordsViewValues, `${path}.recordsView`, diagnostics, true);
  const mediaAspect = readEnum(input.mediaAspect, mediaAspectValues, `${path}.mediaAspect`, diagnostics, true);
  const tableDensity = readEnum(input.tableDensity, tableDensityValues, `${path}.tableDensity`, diagnostics, true);
  if (sidebarWidth) target.sidebarWidth = sidebarWidth;
  if (collapsedSidebarWidth) target.collapsedSidebarWidth = collapsedSidebarWidth;
  if (recordsView) target.recordsView = recordsView;
  if (mediaAspect) target.mediaAspect = mediaAspect;
  if (tableDensity) target.tableDensity = tableDensity;

  for (const [key, value] of Object.entries(input)) {
    if (["sidebarWidth", "collapsedSidebarWidth", "recordsView", "mediaAspect", "tableDensity"].includes(key)) {
      continue;
    }
    if (!isPlainObject(value)) {
      diagnostics.push(diagnostic(`${path}.${key}`, "invalid_section", "Section must be a JSON object.", "warning"));
      continue;
    }
    const normalized = normalizeStyleSlot(value, `${path}.${key}`, diagnostics, true) as UiPackComponentStyle;
    target[key] = { ...(isPlainObject(target[key]) ? target[key] as UiPackComponentStyle : {}), ...normalized };
  }
}

function applyMotionSection(target: UiPackMotion, input: unknown, path: string, diagnostics: UiPackDiagnostic[]): void {
  if (input === undefined) {
    return;
  }
  if (!isPlainObject(input)) {
    diagnostics.push(diagnostic(path, "invalid_section", "Section must be a JSON object.", "warning"));
    return;
  }
  const duration = readEnum(input.duration, motionDurationValues, `${path}.duration`, diagnostics, true);
  const easing = readEnum(input.easing, motionEasingValues, `${path}.easing`, diagnostics, true);
  const hoverLift = readEnum(input.hoverLift, motionTransformValues, `${path}.hoverLift`, diagnostics, true);
  const itemHoverShift = readEnum(input.itemHoverShift, motionTransformValues, `${path}.itemHoverShift`, diagnostics, true);
  const collapse = readEnum(input.collapse, ["none", "widthFade"] as const, `${path}.collapse`, diagnostics, true);
  const progressAnimation = readEnum(input.progressAnimation, progressAnimationValues, `${path}.progressAnimation`, diagnostics, true);
  const reduceMotionFallback = readEnum(input.reduceMotionFallback, ["static", "minimal"] as const, `${path}.reduceMotionFallback`, diagnostics, true);
  if (duration) target.duration = duration;
  if (easing) target.easing = easing;
  if (hoverLift) target.hoverLift = hoverLift;
  if (itemHoverShift) target.itemHoverShift = itemHoverShift;
  if (collapse) target.collapse = collapse;
  if (progressAnimation) target.progressAnimation = progressAnimation;
  if (reduceMotionFallback) target.reduceMotionFallback = reduceMotionFallback;
  reportUnknownKeys(input, ["duration", "easing", "hoverLift", "itemHoverShift", "collapse", "progressAnimation", "reduceMotionFallback"], path, diagnostics);
}

function normalizeStyleSlot(input: Record<string, unknown>, path: string, diagnostics: UiPackDiagnostic[], componentStyle: boolean): UiPackSurfaceStyle | UiPackComponentStyle {
  const normalized: UiPackComponentStyle = {};
  const stringFields = ["fill", "text", "mutedText", "border", "borderTop", "borderRight", "borderBottom", "borderLeft", "shadow", "outline", "ring", "pattern", "shape", "overlay", "divider"] as const;
  for (const field of stringFields) {
    const value = input[field];
    if (typeof value === "string" && value.trim()) {
      normalized[field] = value.trim() as never;
    } else if (value !== undefined) {
      diagnostics.push(diagnostic(`${path}.${field}`, "invalid_token", "Token value is not allowed.", "warning"));
    }
  }
  const radius = readEnum(input.radius, radiusValues, `${path}.radius`, diagnostics, true);
  const arrow = readEnum(input.arrow, ["none", "plain", "bordered"] as const, `${path}.arrow`, diagnostics, true);
  const opacity = readScale(input.opacity, `${path}.opacity`, diagnostics, 0, 1);
  if (radius) normalized.radius = radius;
  if (arrow) normalized.arrow = arrow;
  if (opacity !== undefined) normalized.opacity = opacity;
  const transform = readEnum(input.transform, motionTransformValues, `${path}.transform`, diagnostics, true);
  const transition = readEnum(input.transition, motionDurationValues, `${path}.transition`, diagnostics, true);
  const animation = readEnum(input.animation, progressAnimationValues, `${path}.animation`, diagnostics, true);
  if (transform) normalized.transform = transform;
  if (transition) normalized.transition = transition;
  if (animation) normalized.animation = animation;
  if (componentStyle) {
    const variant = readEnum(input.variant, componentVariantValues, `${path}.variant`, diagnostics, true);
    const height = readEnum(input.height, ["sm", "md", "lg", "xl"] as const, `${path}.height`, diagnostics, true);
    const padding = readEnum(input.padding, spacingScaleValues, `${path}.padding`, diagnostics, true);
    const gap = readEnum(input.gap, spacingScaleValues, `${path}.gap`, diagnostics, true);
    const iconBox = readEnum(input.iconBox, ["none", "soft", "outlined", "filled", "hardBorder"] as const, `${path}.iconBox`, diagnostics, true);
    const valuePlacement = readEnum(input.valuePlacement, ["none", "insideStart", "insideEnd", "outsideEnd"] as const, `${path}.valuePlacement`, diagnostics, true);
    if (variant) normalized.variant = variant;
    if (height) normalized.height = height;
    if (padding) normalized.padding = padding;
    if (gap) normalized.gap = gap;
    if (iconBox) normalized.iconBox = iconBox;
    if (valuePlacement) normalized.valuePlacement = valuePlacement;
    if (isPlainObject(input.states)) {
      normalized.states = {};
      for (const [stateKey, stateValue] of Object.entries(input.states)) {
        if (isPlainObject(stateValue)) {
          normalized.states[stateKey] = normalizeStyleSlot(stateValue, `${path}.states.${stateKey}`, diagnostics, false);
        }
      }
    }
  }
  return normalized;
}

function readString(input: unknown, path: string, diagnostics: UiPackDiagnostic[]): string | null {
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  diagnostics.push(diagnostic(path, "invalid_token", "Token value is not allowed.", "error"));
  return null;
}

function readOptionalString(input: unknown, path: string, diagnostics: UiPackDiagnostic[]): string | undefined {
  if (input === undefined) {
    return undefined;
  }
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  diagnostics.push(diagnostic(path, "invalid_token", "Token value is not allowed.", "warning"));
  return undefined;
}

function readEnum<T extends string>(
  input: unknown,
  allowed: readonly T[],
  path: string,
  diagnostics: UiPackDiagnostic[],
  optional = false,
): T | undefined {
  if (input === undefined && optional) {
    return undefined;
  }
  const normalizedInput = typeof input === "string" ? input.trim() : input;
  if (typeof normalizedInput === "string" && (allowed as readonly string[]).includes(normalizedInput)) {
    return normalizedInput as T;
  }
  diagnostics.push(diagnostic(path, "invalid_token", "Token value is not allowed.", "warning"));
  return undefined;
}

function readScale(input: unknown, path: string, diagnostics: UiPackDiagnostic[], min: number, max: number): number | undefined {
  if (input === undefined) {
    return undefined;
  }
  if (typeof input === "number" && Number.isFinite(input) && input >= min && input <= max) {
    return input;
  }
  diagnostics.push(diagnostic(path, "invalid_token", "Token value is not allowed.", "warning"));
  return undefined;
}

function readRadiusScale(input: unknown, path: string, diagnostics: UiPackDiagnostic[]): number | undefined {
  if (input === undefined) {
    return undefined;
  }
  if (typeof input === "number" && radiusScaleValues.some((value) => value === input)) {
    return input;
  }
  diagnostics.push(diagnostic(path, "invalid_token", "Token value is not allowed.", "warning"));
  return undefined;
}

function readColorOrReference(input: unknown, path: string, diagnostics: UiPackDiagnostic[]): string | undefined {
  if (input === undefined) {
    return undefined;
  }
  if (typeof input === "string" && (colorValuePattern.test(input) || colorTokenKeys.includes(input as ColorTokenKey) || input === "transparent")) {
    return input;
  }
  diagnostics.push(diagnostic(path, "invalid_token", "Token value is not allowed.", "warning"));
  return undefined;
}

function reportUnknownKeys(input: Record<string, unknown>, allowed: readonly string[], path: string, diagnostics: UiPackDiagnostic[], alsoAllowed: readonly string[] = []): void {
  for (const key of Object.keys(input)) {
    if (!allowed.includes(key) && !alsoAllowed.includes(key)) {
      diagnostics.push(diagnostic(`${path}.${key}`, "unknown_token", "Token is not part of the public UI pack format.", "warning"));
    }
  }
}

function diagnostic(path: string, code: string, message: string, severity: UiPackDiagnosticSeverity): UiPackDiagnostic {
  return { path, code, message, severity };
}

function isPlainObject(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

function isBorderToken(input: string): input is BorderToken {
  return (borderTokenValues as readonly string[]).includes(input);
}

function isShadowToken(input: string): input is ShadowToken {
  return (shadowValues as readonly string[]).includes(input);
}

function componentStyle(appearance: UiPackAppearance, key: string): UiPackComponentStyle {
  const value = appearance.components[key];
  return isPlainObject(value) ? value as UiPackComponentStyle : {};
}

function surfaceStyle(appearance: UiPackAppearance, key: string): UiPackSurfaceStyle {
  return appearance.surfaces[key] ?? {};
}

function fillCssValue(appearance: UiPackAppearance, input: string): string {
  if (input in appearance.patterns) {
    return patternCssValue(appearance, input);
  }
  return resolveColorReference(appearance, input);
}

function patternCssValue(appearance: UiPackAppearance, key: string): string {
  const pattern = appearance.patterns[key];
  if (!pattern) {
    return resolveColorReference(appearance, key);
  }
  switch (pattern.kind) {
    case "solid":
      return resolveColorReference(appearance, pattern.base ?? pattern.color ?? "surface");
    case "layeredGradient":
      return layeredGradientCssValue(appearance, pattern.layers);
    case "repeatingLines":
      return `repeating-linear-gradient(0deg, transparent 0, transparent ${Math.max(2, pattern.gap ?? 8) - 1}px, ${resolveColorReference(appearance, pattern.lineColor ?? "border")} ${Math.max(2, pattern.gap ?? 8)}px), ${resolveColorReference(appearance, pattern.base ?? "surface")}`;
    case "dotNoise":
      return `radial-gradient(circle at 1px 1px, ${resolveColorReference(appearance, pattern.dotColor ?? "border")} ${pattern.dotSize ?? 1}px, transparent 0), ${resolveColorReference(appearance, pattern.base ?? "surface")}`;
    case "glass":
      return `linear-gradient(135deg, ${alphaColor(resolveColorReference(appearance, pattern.tint ?? "surface"), pattern.opacity ?? 0.86)}, ${alphaColor(resolveColorReference(appearance, pattern.tint ?? "surface"), Math.max(0.2, (pattern.opacity ?? 0.86) - 0.28))})`;
    case "stripes":
      return `repeating-linear-gradient(45deg, ${resolveColorReference(appearance, pattern.color ?? "accentSoft")} 0, ${resolveColorReference(appearance, pattern.color ?? "accentSoft")} 10px, transparent 10px, transparent 20px), ${resolveColorReference(appearance, pattern.base ?? "surface")}`;
    case "ticks":
      return `repeating-linear-gradient(90deg, ${resolveColorReference(appearance, pattern.color ?? "border")} 0, ${resolveColorReference(appearance, pattern.color ?? "border")} 1px, transparent 1px, transparent 18px), ${resolveColorReference(appearance, pattern.base ?? "surface")}`;
    default:
      return resolveColorReference(appearance, pattern.base ?? "surface");
  }
}

function layeredGradientCssValue(appearance: UiPackAppearance, layers: Array<Record<string, unknown>> | undefined): string {
  if (!layers?.length) {
    return `linear-gradient(180deg, ${appearance.colors.background} 0%, ${appearance.colors.surfaceMuted} 100%)`;
  }
  const cssLayers = layers.map((layer) => {
    const type = layer.type;
    if (type === "radial") {
      const at = layer.at === "topRight" ? "top right" : layer.at === "bottom" ? "50% 100%" : "top left";
      const color = resolveColorReference(appearance, typeof layer.color === "string" ? layer.color : "accentSoft");
      const size = typeof layer.size === "number" ? layer.size : 30;
      return `radial-gradient(circle at ${at}, ${color}, transparent ${size}%)`;
    }
    if (type === "solid") {
      return resolveColorReference(appearance, typeof layer.color === "string" ? layer.color : "background");
    }
    const angle = typeof layer.angle === "number" ? layer.angle : 180;
    const from = resolveColorReference(appearance, typeof layer.from === "string" ? layer.from : "background");
    const to = resolveColorReference(appearance, typeof layer.to === "string" ? layer.to : "surfaceMuted");
    return `linear-gradient(${angle}deg, ${from} 0%, ${to} 100%)`;
  });
  return cssLayers.join(", ");
}

function resolveColorReference(appearance: UiPackAppearance, input: string): string {
  if (input === "transparent" || colorValuePattern.test(input)) {
    return input;
  }
  return appearance.colors[input as ColorTokenKey] ?? input;
}

function borderCssValue(appearance: UiPackAppearance, input: string): string {
  const border = appearance.borders[input as BorderToken];
  if (!border || border.width === 0) {
    return "0 solid transparent";
  }
  return `${border.width}px ${border.style} ${resolveColorReference(appearance, border.color)}`;
}

function shadowTokenCssValue(appearance: UiPackAppearance, input: string): string {
  return shadowCssValue(appearance, appearance.shadows[input as ShadowToken] ?? []);
}

function shadowCssValue(appearance: UiPackAppearance, layers: UiPackShadowLayer[]): string {
  if (!layers.length) {
    return "none";
  }
  return layers
    .map((layer) => `${layer.inset ? "inset " : ""}${layer.x}px ${layer.y}px ${layer.blur}px ${layer.spread}px ${resolveColorReference(appearance, layer.color)}`)
    .join(", ");
}

function radiusCssValue(value: RadiusToken): string {
  return radiusCssValues[value];
}

function scalePx(value: string, scale: number): string {
  if (value === "0" || value === "none" || value === "auto") {
    return value;
  }
  if (!value.endsWith("px")) {
    return value;
  }
  const parsed = Number(value.slice(0, -2));
  if (!Number.isFinite(parsed)) {
    return value;
  }
  return `${Number((parsed * scale).toFixed(3))}px`;
}

function radiusOverrideCssValue(value: number): string {
  return value === 0 ? "0" : `${value}px`;
}

function alphaColor(color: string, alpha: number): string {
  if (color.startsWith("#") && color.length === 7) {
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(3))})`;
  }
  return color;
}

const fontFamilyCssValues: Record<FontFamilyToken, string> = {
  system: "Inter, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif",
  serif: "Georgia, \"Times New Roman\", serif",
  mono: "\"SFMono-Regular\", Consolas, \"Liberation Mono\", monospace",
  rounded: "\"Nunito Sans\", Inter, system-ui, sans-serif",
};

const fontSizeCssValues: Record<FontSizeToken, string> = {
  sm: "13px",
  md: "14px",
  lg: "15px",
};

const spacingScaleCssValues: Record<SpacingScaleToken, string> = {
  compact: "6px",
  default: "8px",
  comfortable: "10px",
};

const controlHeightCssValues: Record<ControlHeightToken, string> = {
  sm: "28px",
  md: "34px",
  lg: "40px",
};

const pagePaddingCssValues: Record<PagePaddingToken, string> = {
  sm: "12px",
  md: "16px",
  lg: "24px",
};

const radiusCssValues: Record<RadiusToken, string> = {
  none: "0",
  xs: "4px",
  sm: "6px",
  md: "8px",
  lg: "12px",
  xl: "18px",
  xxl: "24px",
  panel: "28px",
  pill: "999px",
  full: "999px",
};

const densityCssValues: Record<DensityToken, string> = {
  compact: "0.86",
  default: "1",
  comfortable: "1.14",
};

const sidebarWidthCssValues: Record<SidebarWidthToken, string> = {
  narrow: "220px",
  default: "280px",
  wide: "340px",
  extraWide: "400px",
};

const collapsedWidthCssValues: Record<CollapsedWidthToken, string> = {
  iconOnly: "64px",
  compact: "82px",
  comfortable: "96px",
};

const mediaAspectCssValues: Record<MediaAspectToken, string> = {
  square: "1 / 1",
  video: "16 / 9",
  poster: "3 / 4",
  original: "auto",
};

const durationCssValues: Record<MotionDurationToken, string> = {
  none: "0ms",
  fast: "140ms",
  normal: "180ms",
  slow: "250ms",
};

const easingCssValues: Record<MotionEasingToken, string> = {
  linear: "linear",
  standard: "ease",
  emphasized: "cubic-bezier(0.2, 0, 0, 1)",
};
