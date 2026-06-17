import { invoke } from "@tauri-apps/api/core";
import { translateActiveAppText as t } from "./appLanguage";
import { formatAssetSize } from "./assetImport";
import { assertNoImportSecrets } from "./importSecretScan";
import type { EntityIconColor } from "./entityColors";

export type ImportedAssetDraft = {
  id: string;
  name: string;
  kind: "video" | "image" | "json";
  source: string;
  originalSource?: string;
  sourceType: "file" | "url" | "text";
  size?: string;
  sizeBytes?: number;
  duration?: string;
  resolution?: string;
  mimeType?: string;
  originalFileName?: string;
  checksum?: string;
  embeddedText?: string;
  embeddedBase64?: string;
  embeddedDataBase64?: string;
  relativePath?: string;
  localSourcePath?: string;
  warning?: string;
};

export type ImportedCustomFieldDraft = {
  id: string;
  label: string;
  value: string;
  originalValue?: string;
  assets?: ImportedAssetDraft[];
  children?: ImportedCustomFieldDraft[];
};

export type ImportedDetailLayoutItem = {
  id: string;
  kind: "inputs" | "timing" | "field";
  targetId?: string;
  order: number;
};

export type ImportedProjectDraft = {
  title: string;
  icon: string;
  iconColor?: EntityIconColor;
  createdAt: string;
  requestId: string;
  prompt: string;
  duration: string;
  model: string;
  platform: string;
  generationElapsed: string;
  sourceAccount: string;
  jsonPayload: string;
  resultAssets: ImportedAssetDraft[];
  promptAssets: ImportedAssetDraft[];
  detailLayout?: ImportedDetailLayoutItem[];
  customFields: ImportedCustomFieldDraft[];
  fieldLabels: Record<string, string>;
  costUsd?: number;
  costLabel?: string;
  endpoint?: string;
  statusCode?: string;
  runnerId?: string;
  authMethod?: string;
  importHierarchy?: string[];
  importSource?: string;
};

export type ImportSourceType = "fal-sdk-code" | "fal-share-url" | "xiaoyunque-share-url" | "actrl-package";

export type SupportedImportFormat = {
  sourceType: ImportSourceType;
  endpoint: string;
  requiredFields: string[];
};

export type SplitImportSourceKind = "url" | "unsupported-url" | "json" | "text";

export type SplitImportSourceItem = {
  kind: SplitImportSourceKind;
  source: string;
  start?: number;
  end?: number;
};

interface FalShareImportAssetPayload {
  name: string;
  kind: "video" | "image";
  source: string;
  mimeType?: string | null;
  originalFileName?: string | null;
  sizeBytes?: number | null;
}

interface FalShareImportPayload {
  sourceUrl: string;
  modelPath: string;
  initialInput: Record<string, unknown>;
  requestData: Record<string, unknown>;
  inputAssets: FalShareImportAssetPayload[];
  outputAssets: FalShareImportAssetPayload[];
}

interface ActrlPackageImportPayload {
  draft: ImportedProjectDraft;
  drafts?: ImportedProjectDraft[];
  scope?: "item" | "collection" | "folder" | "bundle";
  rootItemId?: string;
  rootFolderId?: string;
  rootCollectionId?: string;
}

interface ImportJsonFilePayload {
  content: string;
}

type SourceSpan = {
  start: number;
  end: number;
};

type InputProperty = {
  key: string;
  raw: string;
};

type ElementPromptAssetItem = {
  name: string;
  source: string;
};

const SUPPORTED_SOURCE_TYPE_LABELS: Record<ImportSourceType, string> = {
  "fal-sdk-code": "Fal SDK 代码片段",
  "fal-share-url": "Fal 分享链接",
  "xiaoyunque-share-url": "小云雀分享链接",
  "actrl-package": "A-Ctrl 工程包",
};

export const SUPPORTED_IMPORT_FORMATS: SupportedImportFormat[] = [
  {
    sourceType: "actrl-package",
    endpoint: "*.actrl",
    requiredFields: ["manifest.toml", "items/<id>/entry.toml"],
  },
  {
    sourceType: "fal-share-url",
    endpoint: "https://fal.ai/models/...?...share=...",
    requiredFields: ["share"],
  },
  {
    sourceType: "xiaoyunque-share-url",
    endpoint: "https://xyq.jianying.com/replay?...share_id=...",
    requiredFields: ["share_id"],
  },
  {
    sourceType: "fal-sdk-code",
    endpoint: "fal-ai/kling-video/o3/standard/image-to-video",
    requiredFields: ["input.prompt", "input.image_url", "input.end_image_url"],
  },
  {
    sourceType: "fal-sdk-code",
    endpoint: "fal-ai/kling-video/v3/pro/image-to-video",
    requiredFields: ["input.prompt", "input.start_image_url", "input.end_image_url"],
  },
  {
    sourceType: "fal-sdk-code",
    endpoint: "fal-ai/seedance-2/reference-to-video",
    requiredFields: ["input.prompt", "input.image_urls"],
  },
];

const QUOTE_PATTERN = "[\"'`]";
const PROPERTY_PREFIX_PATTERN = "(?:^|[^A-Za-z0-9_$-])";
const KNOWN_INPUT_KEYS = new Set([
  "prompt",
  "text_prompt",
  "description",
  "duration",
  "video_duration",
  "length",
  "image_url",
  "imageUrl",
  "start_image",
  "startImage",
  "start_image_url",
  "startImageUrl",
  "end_image",
  "endImage",
  "end_image_url",
  "endImageUrl",
  "image_urls",
  "reference_images",
  "input_images",
  "images",
  "reference_image_urls",
  "reference_image",
  "input_image",
  "frontal_image_url",
  "elements",
  "reference_videos",
  "input_videos",
  "reference_video",
  "input_video",
  "video_url",
  "videoUrl",
  "generated_video",
  "generatedVideo",
  "output_url",
  "outputUrl",
  "result_url",
  "resultUrl",
  "download_url",
  "outputs",
  "results",
  "generated_files",
]);
const CUSTOM_FIELD_LABELS: Record<string, string> = {
  aspect_ratio: "画幅",
  audio_urls: "音频 URL",
  cfg_scale: "CFG",
  generate_audio: "生成音频",
  multi_prompt: "多提示词",
  negative_prompt: "反向提示词",
  resolution: "分辨率",
  shot_type: "镜头类型",
};

export function sourceTypeLabel(sourceType: ImportSourceType) {
  return t(SUPPORTED_SOURCE_TYPE_LABELS[sourceType] ?? sourceType);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function withoutAuthMethodPayload(value: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => key.trim().toLowerCase() !== "auth_method"),
  );
}

const FAL_SHARE_ID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function isFalShareUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  try {
    const url = new URL(trimmed);
    const share = url.searchParams.get("share")?.trim() ?? "";
    return (
      url.protocol === "https:" &&
      url.hostname.replace(/^www\./i, "") === "fal.ai" &&
      url.pathname.startsWith("/models/") &&
      FAL_SHARE_ID_PATTERN.test(share)
    );
  } catch {
    return false;
  }
}

export function isXiaoyunqueShareUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  try {
    const url = new URL(trimmed);
    return (
      url.protocol === "https:" &&
      (url.hostname === "xyq.jianying.com" || url.hostname === "xiaoyunque.jianying.com") &&
      url.pathname === "/replay" &&
      !!url.searchParams.get("share_id")?.trim()
    );
  } catch {
    return false;
  }
}

function valueAsString(value: unknown) {
  if (typeof value === "string") {
    return value.trim();
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  return "";
}

function valueAsNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function firstStringValueFromObject(value: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  return "";
}

function collectUrlsFromValue(value: unknown): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const push = (candidate: string) => {
    const trimmed = candidate.trim();
    if (!/^https?:\/\//i.test(trimmed) || seen.has(trimmed)) {
      return;
    }

    seen.add(trimmed);
    urls.push(trimmed);
  };

  const visit = (candidate: unknown) => {
    if (typeof candidate === "string") {
      push(candidate);
      return;
    }

    if (Array.isArray(candidate)) {
      candidate.forEach(visit);
      return;
    }

    if (isRecord(candidate) && typeof candidate.url === "string") {
      push(candidate.url);
    }
  };

  visit(value);
  return urls;
}

function extractObjectPropertyUrls(value: Record<string, unknown>, keys: string[]) {
  const urls: string[] = [];
  const seen = new Set<string>();

  for (const key of keys) {
    for (const url of collectUrlsFromValue(value[key])) {
      if (!seen.has(url)) {
        seen.add(url);
        urls.push(url);
      }
    }
  }

  return urls;
}

function extractNestedPropertyUrls(value: unknown, keys: string[]) {
  const urls: string[] = [];
  const seen = new Set<string>();
  const keySet = new Set(keys);

  const pushUrls = (candidate: unknown) => {
    for (const url of collectUrlsFromValue(candidate)) {
      if (!seen.has(url)) {
        seen.add(url);
        urls.push(url);
      }
    }
  };

  const visit = (candidate: unknown) => {
    if (Array.isArray(candidate)) {
      candidate.forEach(visit);
      return;
    }

    if (!isRecord(candidate)) {
      return;
    }

    for (const [key, nested] of Object.entries(candidate)) {
      if (keySet.has(key)) {
        pushUrls(nested);
      }

      visit(nested);
    }
  };

  visit(value);
  return urls;
}

function parseJsonRecord(value: string) {
  try {
    const parsed = JSON.parse(value);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function parseStructuredInputRecord(sourceText: string, inputBody: string) {
  const root = parseJsonRecord(sourceText.trim());
  if (root) {
    if (isRecord(root.input)) {
      return root.input;
    }

    if (isRecord(root.json_input)) {
      return root.json_input;
    }

    return root;
  }

  return parseJsonRecord(`{${inputBody}}`);
}

function collectElementPromptAssetItems(input: Record<string, unknown>) {
  const elements = Array.isArray(input.elements) ? input.elements : [];
  const items: ElementPromptAssetItem[] = [];

  elements.forEach((element, elementIndex) => {
    if (!isRecord(element)) {
      return;
    }

    const elementName = `Element${elementIndex + 1}`;
    const slotsBySource = new Map<string, string[]>();
    const addSlot = (slotName: string, value: unknown) => {
      for (const source of collectUrlsFromValue(value)) {
        const slots = slotsBySource.get(source) ?? [];
        if (!slots.includes(slotName)) {
          slots.push(slotName);
        }
        slotsBySource.set(source, slots);
      }
    };

    addSlot("frontal_image_url", element.frontal_image_url);

    const referenceImages = Array.isArray(element.reference_image_urls) ? element.reference_image_urls : [];
    referenceImages.forEach((value, index) => {
      addSlot(`reference_image_urls[${index + 1}]`, value);
    });

    for (const [source, slots] of slotsBySource.entries()) {
      items.push({
        name: `${elementName}.${slots.join(", ")}`,
        source,
      });
    }
  });

  return items;
}

function stringifyJson(value: unknown) {
  if (value == null || value === "") {
    return "";
  }

  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return "";
  }
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isUrl(value: string) {
  return /^https?:\/\//i.test(value.trim());
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function guessFileName(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  const parts = trimmed.split(/[\\/]/);
  return parts[parts.length - 1] ?? trimmed;
}

function isLocalPath(value: string) {
  const trimmed = value.trim();
  return /^[A-Za-z]:[\\/]/.test(trimmed) || /^\\\\/.test(trimmed) || /^\.{0,2}[\\/]/.test(trimmed) || /^\//.test(trimmed);
}

function sourceTypeForAsset(value: string): ImportedAssetDraft["sourceType"] {
  if (isUrl(value)) {
    return "url";
  }

  return isLocalPath(value) ? "file" : "text";
}

function inferAssetKind(value: string, fallback: "video" | "image" | "json" = "image") {
  const lower = value.toLowerCase();

  if (/\.(mp4|mov|webm|mkv)$/i.test(lower)) {
    return "video";
  }

  if (/\.json$/i.test(lower)) {
    return "json";
  }

  if (/\.(png|jpg|jpeg|webp|gif)$/i.test(lower)) {
    return "image";
  }

  return fallback;
}

function extensionForAssetSource(source: string, kind: "video" | "image" | "json") {
  const rawSourcePath = source.trim().split(/[?#]/, 1)[0] ?? "";
  let sourcePath = rawSourcePath;
  try {
    sourcePath = decodeURIComponent(rawSourcePath);
  } catch {
    sourcePath = rawSourcePath;
  }
  const match = /\.([A-Za-z0-9]{1,8})$/i.exec(sourcePath);
  if (match?.[1]) {
    return match[1].toLowerCase();
  }

  if (kind === "video") {
    return "mp4";
  }

  if (kind === "json") {
    return "json";
  }

  return "png";
}

function assetFileName(name: string, source: string, kind: "video" | "image" | "json") {
  const baseName = name.trim() || guessFileName(source) || "asset";
  const hasExtension = /\.[A-Za-z0-9]{1,8}$/.test(baseName);
  return hasExtension ? baseName : `${baseName}.${extensionForAssetSource(source, kind)}`;
}

function tokenList(value: string) {
  const tokens = new Set<string>();

  for (const match of value.matchAll(/@([A-Za-z0-9._-]+)/g)) {
    const token = match[1]?.trim();
    if (token) {
      tokens.add(token);
    }
  }

  for (const match of value.matchAll(/\[([A-Za-z0-9._-]+)\]/g)) {
    const token = match[1]?.trim();
    if (token) {
      tokens.add(token);
    }
  }

  return Array.from(tokens);
}

function normalizeCost(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return {
      costUsd: undefined,
      costLabel: "",
    };
  }

  const numericValue = Number(trimmed.replace(/[^0-9.-]+/g, ""));
  const hasCurrency = /[$€£¥￥]|usd|cny|eur|rmb|jpy|gbp/i.test(trimmed);

  return {
    costUsd: Number.isFinite(numericValue) ? numericValue : undefined,
    costLabel: hasCurrency ? trimmed : `$${trimmed}`,
  };
}

function uniqueValues(values: string[]) {
  return Array.from(new Set(values.map((item) => item.trim()).filter(Boolean)));
}

function unquoteLiteral(value: string) {
  const trimmed = value.trim();
  const quote = trimmed[0];
  if ((quote === "\"" || quote === "'" || quote === "`") && trimmed.endsWith(quote)) {
    return trimmed.slice(1, -1);
  }

  return trimmed;
}

function formatRawValue(value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return "";
  }

  return unquoteLiteral(trimmed);
}

function shouldKeepCustomValue(value: string) {
  const trimmed = value.trim();
  return !!trimmed && trimmed !== "[]" && trimmed !== "{}" && trimmed !== "null" && trimmed !== "undefined";
}

function isAudioSource(value: string) {
  const sourcePath = value.trim().split(/[?#]/, 1)[0] ?? "";
  return /\.(mp3|wav|m4a|aac|flac|ogg|oga|opus)$/i.test(sourcePath);
}

function extractQuotedPropertyValues(source: string, keys: string[]) {
  const results: string[] = [];

  for (const key of keys) {
    const pattern = new RegExp(
      `${PROPERTY_PREFIX_PATTERN}(?:${QUOTE_PATTERN})?${escapeRegExp(key)}(?:${QUOTE_PATTERN})?\\s*:\\s*(${QUOTE_PATTERN})([\\s\\S]*?)\\1`,
      "gi",
    );

    for (const match of source.matchAll(pattern)) {
      const value = match[2]?.trim();
      if (value) {
        results.push(value);
      }
    }
  }

  return uniqueValues(results);
}

function extractBarePropertyValues(source: string, keys: string[]) {
  const results: string[] = [];

  for (const key of keys) {
    const pattern = new RegExp(
      `${PROPERTY_PREFIX_PATTERN}(?:${QUOTE_PATTERN})?${escapeRegExp(key)}(?:${QUOTE_PATTERN})?\\s*:\\s*([^,}\\]\\r\\n]+)`,
      "gi",
    );

    for (const match of source.matchAll(pattern)) {
      const value = formatRawValue(match[1] ?? "");
      if (value) {
        results.push(value);
      }
    }
  }

  return uniqueValues(results);
}

function extractArrayPropertyUrls(source: string, keys: string[]) {
  const results: string[] = [];

  for (const key of keys) {
    const pattern = new RegExp(
      `${PROPERTY_PREFIX_PATTERN}(?:${QUOTE_PATTERN})?${escapeRegExp(key)}(?:${QUOTE_PATTERN})?\\s*:\\s*\\[([\\s\\S]*?)\\]`,
      "gi",
    );

    for (const match of source.matchAll(pattern)) {
      const body = match[1] ?? "";
      const urlPattern = /https?:\/\/[^\s"'`,\]}]+/gi;
      for (const urlMatch of body.matchAll(urlPattern)) {
        const value = urlMatch[0]?.trim();
        if (value) {
          results.push(value);
        }
      }
    }
  }

  return uniqueValues(results);
}

function extractCallStringArg(source: string, callName: string) {
  const pattern = new RegExp(`\\b${escapeRegExp(callName)}\\s*\\.\\s*subscribe\\s*\\(\\s*(${QUOTE_PATTERN})([\\s\\S]*?)\\1`, "i");
  const match = pattern.exec(source);
  return match?.[2]?.trim() ?? "";
}

function firstValue(source: string, keys: string[]) {
  return extractQuotedPropertyValues(source, keys)[0] ?? extractBarePropertyValues(source, keys)[0] ?? "";
}

function findMatchingClose(source: string, openIndex: number, openChar: "{" | "[" | "(", closeChar: "}" | "]" | ")") {
  let depth = 0;
  let quote = "";
  let escaped = false;

  for (let index = openIndex; index < source.length; index += 1) {
    const char = source[index];

    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = "";
      }
      continue;
    }

    if (char === "\"" || char === "'" || char === "`") {
      quote = char;
      continue;
    }

    if (char === openChar) {
      depth += 1;
      continue;
    }

    if (char === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

function extractObjectPropertyBody(source: string, key: string) {
  const pattern = new RegExp(`${PROPERTY_PREFIX_PATTERN}(?:${QUOTE_PATTERN})?${escapeRegExp(key)}(?:${QUOTE_PATTERN})?\\s*:\\s*\\{`, "i");
  const match = pattern.exec(source);
  if (!match) {
    return "";
  }

  const openIndex = match.index + match[0].lastIndexOf("{");
  const closeIndex = findMatchingClose(source, openIndex, "{", "}");
  if (closeIndex < 0) {
    return "";
  }

  return source.slice(openIndex + 1, closeIndex);
}

function readPropertyKey(source: string, startIndex: number) {
  let index = startIndex;
  while (/\s|,/.test(source[index] ?? "")) {
    index += 1;
  }

  const quote = source[index];
  if (quote === "\"" || quote === "'" || quote === "`") {
    const closeIndex = source.indexOf(quote, index + 1);
    if (closeIndex < 0) {
      return null;
    }

    return {
      key: source.slice(index + 1, closeIndex),
      nextIndex: closeIndex + 1,
    };
  }

  const match = /^[A-Za-z_$][\w$-]*/.exec(source.slice(index));
  if (!match) {
    return null;
  }

  return {
    key: match[0],
    nextIndex: index + match[0].length,
  };
}

function readPropertyValue(source: string, startIndex: number) {
  let index = startIndex;
  while (/\s/.test(source[index] ?? "")) {
    index += 1;
  }

  const start = index;
  const openChar = source[index];
  if (openChar === "{") {
    const closeIndex = findMatchingClose(source, index, "{", "}");
    return closeIndex < 0 ? null : { raw: source.slice(start, closeIndex + 1), nextIndex: closeIndex + 1 };
  }

  if (openChar === "[") {
    const closeIndex = findMatchingClose(source, index, "[", "]");
    return closeIndex < 0 ? null : { raw: source.slice(start, closeIndex + 1), nextIndex: closeIndex + 1 };
  }

  if (openChar === "\"" || openChar === "'" || openChar === "`") {
    let escaped = false;
    for (index += 1; index < source.length; index += 1) {
      const char = source[index];
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === openChar) {
        return { raw: source.slice(start, index + 1), nextIndex: index + 1 };
      }
    }
    return null;
  }

  while (index < source.length && source[index] !== "," && source[index] !== "\n" && source[index] !== "\r") {
    index += 1;
  }

  return { raw: source.slice(start, index), nextIndex: index };
}

function extractTopLevelProperties(source: string) {
  const properties: InputProperty[] = [];
  let index = 0;

  while (index < source.length) {
    const keyResult = readPropertyKey(source, index);
    if (!keyResult) {
      index += 1;
      continue;
    }

    let colonIndex = keyResult.nextIndex;
    while (/\s/.test(source[colonIndex] ?? "")) {
      colonIndex += 1;
    }

    if (source[colonIndex] !== ":") {
      index = keyResult.nextIndex;
      continue;
    }

    const valueResult = readPropertyValue(source, colonIndex + 1);
    if (!valueResult) {
      index = colonIndex + 1;
      continue;
    }

    properties.push({
      key: keyResult.key,
      raw: valueResult.raw.trim(),
    });
    index = valueResult.nextIndex + 1;
  }

  return properties;
}

function sourceTypeFor(source: string): ImportSourceType | "" {
  return /@fal-ai\/client|fal\s*\.\s*subscribe\s*\(/i.test(source) ? "fal-sdk-code" : "";
}

function unnamedImportedAssetName(kind: "video" | "image" | "json") {
  if (kind === "image") {
    return t("未命名图片");
  }
  if (kind === "video") {
    return t("未命名视频");
  }
  return t("未命名JSON");
}

function makeAsset(name: string, source: string, fallbackKind: "video" | "image" | "json"): ImportedAssetDraft {
  const kind = inferAssetKind(source, fallbackKind);
  const trimmedSource = source.trim();

  return {
    id: makeId(fallbackKind),
    name: name.trim() || guessFileName(source) || unnamedImportedAssetName(fallbackKind),
    kind,
    source: trimmedSource,
    originalSource: trimmedSource || undefined,
    sourceType: sourceTypeForAsset(trimmedSource),
    originalFileName: assetFileName(name, trimmedSource, kind),
  };
}

function mergeAssets(target: ImportedAssetDraft[], assets: ImportedAssetDraft[]) {
  for (const asset of assets) {
    if (!target.some((item) => item.source.trim() === asset.source.trim())) {
      target.push(asset);
    }
  }
}

function addNamedAsset(
  target: ImportedAssetDraft[],
  source: string,
  fallbackKind: "video" | "image" | "json",
  preferredName = "",
) {
  if (!source.trim()) {
    return;
  }

  const asset = makeAsset(preferredName, source, fallbackKind);
  asset.name = preferredName.trim() || guessFileName(asset.source) || "asset";
  asset.originalFileName = assetFileName(preferredName, asset.source, asset.kind);
  asset.originalSource = asset.source || undefined;
  asset.sourceType = sourceTypeForAsset(asset.source);
  mergeAssets(target, [asset]);
}

function addCustomField(target: ImportedCustomFieldDraft[], label: string, value: string) {
  if (!shouldKeepCustomValue(value)) {
    return;
  }

  if (target.some((field) => field.label === label && field.value === value)) {
    return;
  }

  target.push({
    id: makeId("field"),
    label,
    value,
  });
}

function addCustomFieldWithOriginal(
  target: ImportedCustomFieldDraft[],
  label: string,
  value: string,
  originalValue = value,
) {
  if (!shouldKeepCustomValue(value)) {
    return;
  }

  if (target.some((field) => field.label === label && field.value === value)) {
    return;
  }

  target.push({
    id: makeId("field"),
    label,
    value,
    originalValue: shouldKeepCustomValue(originalValue) ? originalValue : undefined,
  });
}

const FAL_SHARE_DUPLICATE_CUSTOM_FIELD_LABELS = new Set([
  "导入代码",
  "调用模型",
  "接口端点",
  "状态码",
  "生成耗时",
  "输入 JSON",
  "输出 JSON",
  "请求详情 JSON",
]);

function falShareAssetSourceSet(assets: ImportedAssetDraft[]) {
  const sources = new Set<string>();
  for (const asset of assets) {
    const source = asset.source.trim();
    const originalSource = asset.originalSource?.trim() ?? "";
    if (source) {
      sources.add(source);
    }
    if (originalSource) {
      sources.add(originalSource);
    }
  }
  return sources;
}

function filterFalShareCustomFields(
  fields: ImportedCustomFieldDraft[],
  promptAssets: ImportedAssetDraft[],
  resultAssets: ImportedAssetDraft[],
) {
  const assetSources = falShareAssetSourceSet([...promptAssets, ...resultAssets]);

  return fields.filter((field) => {
    const label = field.label.trim();
    if (FAL_SHARE_DUPLICATE_CUSTOM_FIELD_LABELS.has(label)) {
      return false;
    }

    const value = field.value.trim();
    const originalValue = field.originalValue?.trim() ?? "";

    if (assetSources.has(value) || (originalValue && assetSources.has(originalValue))) {
      return false;
    }

    return true;
  });
}

function addMappedCustomFields(target: ImportedCustomFieldDraft[], properties: InputProperty[]) {
  for (const property of properties) {
    if (KNOWN_INPUT_KEYS.has(property.key)) {
      continue;
    }

    const value = formatRawValue(property.raw);
    if (!shouldKeepCustomValue(value)) {
      continue;
    }

    addCustomField(target, CUSTOM_FIELD_LABELS[property.key] ?? property.key, value);
  }
}

function importedAssetFromFalShare(
  asset: FalShareImportAssetPayload,
  _preferredName = "",
): ImportedAssetDraft {
  const source = asset.source.trim();
  const kind = asset.kind;
  const name = asset.name.trim() || guessFileName(source) || unnamedImportedAssetName(kind);
  const originalFileName = asset.originalFileName?.trim() || assetFileName(name, source, kind);

  return {
    id: makeId(kind),
    name,
    kind,
    source,
    originalSource: source || undefined,
    sourceType: sourceTypeForAsset(source),
    mimeType: asset.mimeType?.trim() || undefined,
    sizeBytes: typeof asset.sizeBytes === "number" && Number.isFinite(asset.sizeBytes) ? asset.sizeBytes : undefined,
    size: formatAssetSize(asset.sizeBytes),
    originalFileName,
  };
}

function importedAssetFromFalShareWithName(asset: FalShareImportAssetPayload, preferredName = "") {
  if (!preferredName.trim()) {
    return importedAssetFromFalShare(asset, preferredName);
  }

  const imported = importedAssetFromFalShare(asset, preferredName);
  imported.name = preferredName.trim();
  imported.originalFileName = asset.originalFileName?.trim() || assetFileName(imported.name, imported.source, imported.kind);
  return imported;
}

function addFalShareNamedAsset(
  target: ImportedAssetDraft[],
  availableAssets: FalShareImportAssetPayload[],
  consumedSources: Set<string>,
  source: string,
  fallbackKind: "video" | "image" | "json",
  preferredName: string,
) {
  const trimmedSource = source.trim();
  if (!trimmedSource || consumedSources.has(trimmedSource)) {
    return;
  }

  consumedSources.add(trimmedSource);
  const matchedAsset = availableAssets.find((asset) => asset.source.trim() === trimmedSource);
  const asset = matchedAsset
    ? importedAssetFromFalShareWithName(matchedAsset, preferredName)
    : makeAsset(preferredName, trimmedSource, fallbackKind);

  asset.name = preferredName.trim() || asset.name.trim();
  asset.originalSource = asset.source || undefined;
  asset.sourceType = sourceTypeForAsset(asset.source);
  mergeAssets(target, [asset]);
}

function buildFalSharePromptAssets(
  initialInput: Record<string, unknown>,
  prompt: string,
  availableAssets: FalShareImportAssetPayload[],
) {
  const promptTokens = new Set(tokenList(prompt).map((item) => item.toUpperCase()));
  const promptAssets: ImportedAssetDraft[] = [];
  const consumedSources = new Set<string>();
  const startImage = firstStringValueFromObject(initialInput, [
    "start_image",
    "startImage",
    "start_image_url",
    "startImageUrl",
  ]);
  const imageUrl = firstStringValueFromObject(initialInput, ["image_url", "imageUrl"]);
  const endImage = firstStringValueFromObject(initialInput, ["end_image", "endImage", "end_image_url", "endImageUrl"]);
  const inputImageUrls = extractNestedPropertyUrls(initialInput, ["image_urls"]);
  const elementImages = collectElementPromptAssetItems(initialInput);
  const referenceImages = [
    ...extractNestedPropertyUrls(initialInput, ["reference_images", "input_images", "images", "reference_image_urls"]),
    ...extractNestedPropertyUrls(initialInput, ["reference_image", "input_image"]),
  ];
  const referenceVideos = [
    ...extractNestedPropertyUrls(initialInput, ["reference_videos", "input_videos", "video_urls"]),
    ...extractNestedPropertyUrls(initialInput, ["reference_video", "input_video"]),
  ];

  const startImageSource = startImage || imageUrl;
  const startImageLabel = promptTokens.has("START_IMAGE")
    ? "START_IMAGE"
    : startImage
      ? "start_image_url"
      : "image_url";
  addFalShareNamedAsset(promptAssets, availableAssets, consumedSources, startImageSource, "image", startImageLabel);

  if (startImage && imageUrl && startImage !== imageUrl && !promptTokens.has("START_IMAGE")) {
    addFalShareNamedAsset(promptAssets, availableAssets, consumedSources, imageUrl, "image", "image_url");
  }

  const endImageLabel = promptTokens.has("END_IMAGE") ? "END_IMAGE" : "end_image_url";
  addFalShareNamedAsset(promptAssets, availableAssets, consumedSources, endImage, "image", endImageLabel);

  inputImageUrls.forEach((url, index) => {
    const tokenLabel = `IMAGE${index + 1}`;
    const imageLabel = promptTokens.has(tokenLabel) ? `Image${index + 1}` : `image_urls[${index + 1}]`;
    addFalShareNamedAsset(promptAssets, availableAssets, consumedSources, url, "image", imageLabel);
  });

  elementImages.forEach((item) => {
    addFalShareNamedAsset(promptAssets, availableAssets, consumedSources, item.source, "image", item.name);
  });

  referenceImages.forEach((url, index) => {
    const elementLabel = `ELEMENT${index + 1}`;
    const labelPrefix = promptTokens.has(elementLabel) ? "Element" : "参考图";
    addFalShareNamedAsset(promptAssets, availableAssets, consumedSources, url, "image", `${labelPrefix}${index + 1}`);
  });

  referenceVideos.forEach((url, index) => {
    const tokenLabel = `VIDEO${index + 1}`;
    const label = promptTokens.has(tokenLabel) ? `Video${index + 1}` : `参考视频${index + 1}`;
    addFalShareNamedAsset(promptAssets, availableAssets, consumedSources, url, "video", label);
  });

  for (const asset of availableAssets) {
    addFalShareNamedAsset(promptAssets, availableAssets, consumedSources, asset.source, asset.kind, asset.name.trim());
  }

  return promptAssets;
}

function buildFalShareResultAssets(
  requestData: Record<string, unknown>,
  availableAssets: FalShareImportAssetPayload[],
) {
  const resultAssets: ImportedAssetDraft[] = [];
  const consumedSources = new Set<string>();
  const jsonOutput = isRecord(requestData.json_output) ? requestData.json_output : {};
  const primaryResultUrls = [
    ...extractObjectPropertyUrls(jsonOutput, ["video", "image", "output", "result"]),
    ...extractObjectPropertyUrls(jsonOutput, ["videos", "images", "outputs", "results"]),
  ].filter((url) => !isAudioSource(url));

  primaryResultUrls.forEach((url, index) => {
    const matchedAsset = availableAssets.find((asset) => asset.source.trim() === url.trim());
    const fallbackKind = matchedAsset?.kind ?? "video";
    const defaultName = primaryResultUrls.length > 1 ? `Result${index + 1}` : "Result";
    addFalShareNamedAsset(resultAssets, availableAssets, consumedSources, url, fallbackKind, defaultName);
  });

  availableAssets.forEach((asset, index) => {
    const fallbackName = availableAssets.length > 1 ? `Result${index + 1}` : "Result";
    addFalShareNamedAsset(resultAssets, availableAssets, consumedSources, asset.source, asset.kind, fallbackName);
  });

  return resultAssets;
}

function applyFalShareAssetMetadata(
  assets: ImportedAssetDraft[],
  availableAssets: FalShareImportAssetPayload[],
) {
  return assets.map((asset) => {
    const matchedAsset = availableAssets.find((item) => item.source.trim() === asset.source.trim());
    if (!matchedAsset) {
      return asset;
    }

    const sizeBytes =
      typeof matchedAsset.sizeBytes === "number" && Number.isFinite(matchedAsset.sizeBytes)
        ? matchedAsset.sizeBytes
        : asset.sizeBytes;

    return {
      ...asset,
      mimeType: matchedAsset.mimeType?.trim() || asset.mimeType,
      sizeBytes,
      size: formatAssetSize(sizeBytes) ?? asset.size,
      originalFileName: matchedAsset.originalFileName?.trim() || asset.originalFileName,
    };
  });
}

async function importFalShareUrl(sourceUrl: string): Promise<ImportedProjectDraft> {
  const payload = await invoke<FalShareImportPayload>("fetch_fal_share_import", {
    source: sourceUrl,
  });
  const requestData = isRecord(payload.requestData) ? withoutAuthMethodPayload(payload.requestData) : {};
  const requestJsonInput = isRecord(requestData.json_input) ? requestData.json_input : {};
  const initialInput = isRecord(payload.initialInput) && Object.keys(payload.initialInput).length
    ? payload.initialInput
    : requestJsonInput;
  const effectiveInput = Object.keys(requestJsonInput).length ? requestJsonInput : initialInput;
  const requestId = valueAsString(requestData.request_id);
  const endpoint = valueAsString(requestData.endpoint);
  const calledEndpoint =
    valueAsString(requestData.called_endpoint) || payload.modelPath.trim();
  const effectiveEndpoint = calledEndpoint || endpoint || payload.modelPath.trim();
  const commonSourceText = `fal.subscribe(${JSON.stringify(effectiveEndpoint)}, {\n  input: ${stringifyJson(effectiveInput)}\n});`;
  const commonDraft = await parseImportedProjectSource(commonSourceText);
  const prompt = commonDraft.prompt || valueAsString(effectiveInput.prompt) || valueAsString(initialInput.prompt);
  const createdAt =
    valueAsString(requestData.ended_at) ||
    valueAsString(requestData.submitted_at) ||
    valueAsString(requestData.started_at) ||
    "";
  const statusCodeValue = requestData.status_code;
  const statusCode =
    typeof statusCodeValue === "number" && Number.isFinite(statusCodeValue)
      ? String(statusCodeValue)
      : valueAsString(statusCodeValue);
  const costNumber =
    valueAsNumber(requestData.cost) ??
    (() => {
      const nanoUsd = valueAsNumber(requestData.cost_estimate_nano_usd);
      return nanoUsd == null ? undefined : nanoUsd / 1_000_000_000;
    })();
  const cost = normalizeCost(costNumber == null ? "" : String(costNumber));
  const sourceAccount = "";
  const runnerId = valueAsString(requestData.runner_id);
  const importedCustomFields = commonDraft.customFields.filter(
    (field) => field.value !== commonSourceText,
  );
  const promptAssets = applyFalShareAssetMetadata(
    commonDraft.promptAssets.length
      ? commonDraft.promptAssets
      : buildFalSharePromptAssets(effectiveInput, prompt, payload.inputAssets),
    payload.inputAssets,
  );
  const resultAssets = applyFalShareAssetMetadata(
    buildFalShareResultAssets(requestData, payload.outputAssets),
    payload.outputAssets,
  );
  const customFields = filterFalShareCustomFields(importedCustomFields, promptAssets, resultAssets);
  const requestDetailsJson = Object.keys(requestData).length ? stringifyJson(requestData) : "";
  addCustomField(customFields, "请求编号", requestId);
  addCustomField(customFields, "来源账户", sourceAccount);
  addCustomField(customFields, "花费", cost.costLabel);
  addCustomField(customFields, "状态码", statusCode);
  addCustomField(customFields, "运行编号", runnerId);
  addCustomField(customFields, "请求详情 JSON", requestDetailsJson);

  return {
    title: "",
    icon: "",
    createdAt,
    requestId: "",
    prompt: "",
    duration: "",
    model: calledEndpoint || endpoint,
    platform: "",
    generationElapsed: "",
    sourceAccount: "",
    jsonPayload: requestDetailsJson,
    resultAssets,
    promptAssets,
    customFields,
    fieldLabels: {},
    costUsd: undefined,
    costLabel: "",
    endpoint: undefined,
    statusCode: undefined,
    runnerId: undefined,
    authMethod: undefined,
  };
}

async function importXiaoyunqueShareUrl(sourceUrl: string): Promise<ImportedProjectDraft> {
  return invoke<ImportedProjectDraft>("fetch_xiaoyunque_share_import", {
    source: sourceUrl,
  });
}

function hasRequiredFields(format: SupportedImportFormat, inputBody: string) {
  return format.requiredFields.every((fieldPath) => {
    const key = fieldPath.split(".").pop() ?? fieldPath;
    return !!firstValue(inputBody, [key]) || extractArrayPropertyUrls(inputBody, [key]).length > 0;
  });
}

function matchingSupportedFormat(sourceType: ImportSourceType | "", endpoint: string, inputBody: string) {
  if (!sourceType || !endpoint) {
    return null;
  }

  return (
    SUPPORTED_IMPORT_FORMATS.find(
      (format) =>
        format.sourceType === sourceType &&
        format.endpoint === endpoint &&
        hasRequiredFields(format, inputBody),
    ) ?? null
  );
}

export async function parseImportedProjectSource(sourceText: string): Promise<ImportedProjectDraft> {
  assertNoImportSecrets(sourceText);
  const trimmedSource = sourceText.trim();
  if (!trimmedSource) {
    throw new Error(t("请输入内容。"));
  }

  if (isFalShareUrl(trimmedSource)) {
    return importFalShareUrl(trimmedSource);
  }

  if (isXiaoyunqueShareUrl(trimmedSource)) {
    return importXiaoyunqueShareUrl(trimmedSource);
  }

  const sourceType = sourceTypeFor(trimmedSource);
  const endpoint = sourceType === "fal-sdk-code" ? extractCallStringArg(trimmedSource, "fal") : "";
  const inputBody = extractObjectPropertyBody(trimmedSource, "input") || trimmedSource;
  const structuredInput = parseStructuredInputRecord(trimmedSource, inputBody);
  const inputProperties = extractTopLevelProperties(inputBody);
  const supportedFormat = matchingSupportedFormat(sourceType, endpoint, inputBody);
  const prompt = firstValue(inputBody, ["prompt", "text_prompt", "description"]);
  const platform = sourceType === "fal-sdk-code" ? "fal.ai" : "";
  const model = endpoint || firstValue(inputBody, ["model", "model_name"]);
  const requestId = firstValue(trimmedSource, ["requestId", "request_id", "job_id"]);
  const duration = firstValue(inputBody, ["duration", "video_duration", "length"]);
  const createdAt = firstValue(trimmedSource, ["createdAt", "created_at", "submit_time", "submitted_at"]);
  const generationElapsed = firstValue(trimmedSource, [
    "elapsed",
    "latency",
    "generation_time",
    "runtime",
    "execution_time",
  ]);
  const sourceAccount = firstValue(trimmedSource, ["account", "user", "account_name", "owner"]);
  const cost = normalizeCost(firstValue(trimmedSource, ["cost", "price", "amount", "total_cost", "usd_cost"]));

  const promptTokens = new Set(tokenList(prompt).map((item) => item.toUpperCase()));
  const resultAssets: ImportedAssetDraft[] = [];
  const promptAssets: ImportedAssetDraft[] = [];
  const customFields: ImportedCustomFieldDraft[] = [];

  const startImage = firstValue(inputBody, ["start_image", "startImage", "start_image_url", "startImageUrl"]);
  const imageUrl = firstValue(inputBody, ["image_url", "imageUrl"]);
  const endImage = firstValue(inputBody, ["end_image", "endImage", "end_image_url", "endImageUrl"]);
  const inputImageUrls = extractArrayPropertyUrls(inputBody, ["image_urls"]);
  const elementImages = structuredInput ? collectElementPromptAssetItems(structuredInput) : [];
  const elementImageSources = new Set(elementImages.map((item) => item.source));

  addCustomFieldWithOriginal(customFields, "提示词", prompt);
  addCustomField(customFields, "时长", duration);
  addCustomField(customFields, "平台", platform);
  addCustomField(customFields, "请求编号", requestId);
  addCustomField(customFields, "生成耗时", generationElapsed);
  addCustomField(customFields, "生成时账户", sourceAccount);
  addCustomField(customFields, "花费", cost.costLabel);
  const startImageSource = startImage || imageUrl;
  const startImageLabel = promptTokens.has("START_IMAGE") ? "START_IMAGE" : startImage ? "start_image_url" : "image_url";
  if (startImageSource) {
    addCustomFieldWithOriginal(
      customFields,
      startImageLabel,
      startImageSource,
    );
    addNamedAsset(promptAssets, startImageSource, "image", startImageLabel);
  }
  if (startImage && imageUrl && startImage !== imageUrl && !promptTokens.has("START_IMAGE")) {
    addCustomFieldWithOriginal(customFields, "image_url", imageUrl);
    addNamedAsset(promptAssets, imageUrl, "image", "image_url");
  }
  const endImageLabel = promptTokens.has("END_IMAGE") ? "END_IMAGE" : "end_image_url";
  addCustomFieldWithOriginal(customFields, endImageLabel, endImage);
  addNamedAsset(promptAssets, endImage, "image", endImageLabel);
  inputImageUrls.forEach((url, index) => {
    const tokenLabel = `IMAGE${index + 1}`;
    const imageLabel = promptTokens.has(tokenLabel) ? `Image${index + 1}` : `image_urls[${index + 1}]`;
    addCustomFieldWithOriginal(customFields, imageLabel, url);
    addNamedAsset(promptAssets, url, "image", `Image${index + 1}`);
  });

  elementImages.forEach((item) => {
    addCustomFieldWithOriginal(customFields, item.name, item.source);
    addNamedAsset(promptAssets, item.source, "image", item.name);
  });

  const referenceImages = [
    ...extractArrayPropertyUrls(inputBody, ["reference_images", "input_images", "images", "reference_image_urls"]),
    ...extractQuotedPropertyValues(inputBody, ["reference_image", "input_image"]),
  ].filter((url) => !elementImageSources.has(url));
  referenceImages.forEach((url, index) => {
    const elementLabel = `ELEMENT${index + 1}`;
    const labelPrefix = supportedFormat?.endpoint.includes("kling-video/v3") || promptTokens.has(elementLabel) ? "Element" : "参考图";
    const label = `${labelPrefix}${index + 1}`;
    addCustomFieldWithOriginal(customFields, label, url);
    addNamedAsset(promptAssets, url, "image", label);
  });

  const frontalImages = extractQuotedPropertyValues(inputBody, ["frontal_image_url"]).filter(
    (url) => !elementImageSources.has(url),
  );
  frontalImages.forEach((url, index) => {
    const label = frontalImages.length > 1 ? `frontal_image_url[${index + 1}]` : "frontal_image_url";
    addCustomFieldWithOriginal(customFields, label, url);
    addNamedAsset(promptAssets, url, "image", label);
  });

  const referenceVideos = [
    ...extractArrayPropertyUrls(inputBody, ["reference_videos", "input_videos"]),
    ...extractQuotedPropertyValues(inputBody, ["reference_video", "input_video"]),
  ];
  referenceVideos.forEach((url, index) => {
    const label = `ReferenceVideo${index + 1}`;
    addNamedAsset(promptAssets, url, "video", label);
    addCustomFieldWithOriginal(customFields, `参考视频${index + 1}`, url);
  });

  const outputUrls = uniqueValues([
    ...extractQuotedPropertyValues(inputBody, [
      "video_url",
      "videoUrl",
      "generated_video",
      "generatedVideo",
      "output_url",
      "outputUrl",
      "result_url",
      "resultUrl",
      "download_url",
    ]),
    ...extractArrayPropertyUrls(inputBody, ["outputs", "results", "generated_files"]),
  ]);
  outputUrls.forEach((url, index) => {
    addNamedAsset(resultAssets, url, inferAssetKind(url, "video"), outputUrls.length > 1 ? `Result${index + 1}` : "Result");
  });

  addMappedCustomFields(customFields, inputProperties);
  addCustomField(customFields, "导入代码", sourceText);

  if (!prompt && !model && !platform && !requestId && !resultAssets.length && customFields.length <= 1) {
    throw new Error(t("无法解析代码。"));
  }

  return {
    title: "",
    icon: "",
    createdAt,
    requestId: "",
    prompt: "",
    duration: "",
    model,
    platform: "",
    generationElapsed: "",
    sourceAccount: "",
    jsonPayload: "",
    resultAssets,
    promptAssets,
    customFields,
    fieldLabels: {},
    costUsd: undefined,
    costLabel: "",
    endpoint: undefined,
    statusCode: undefined,
    runnerId: undefined,
    authMethod: undefined,
  };
}

function isObjectLikeJson(value: unknown) {
  return !!value && typeof value === "object";
}

function isJsonImportItem(value: unknown) {
  return isRecord(value);
}

function trimmedSourceSpan(raw: string, sourceStart = 0) {
  const match = /\S/.exec(raw);
  if (!match) {
    return {};
  }

  const start = sourceStart + match.index;
  return {
    start,
    end: start + raw.trim().length,
  };
}

function jsonArrayItemSpans(raw: string): SourceSpan[] {
  const outerStart = raw.indexOf("[");
  if (outerStart < 0) {
    return [];
  }

  const outerEnd = findMatchingClose(raw, outerStart, "[", "]");
  if (outerEnd < 0) {
    return [];
  }

  const spans: SourceSpan[] = [];
  let index = outerStart + 1;
  while (index < outerEnd) {
    while (index < outerEnd && /[\s,]/.test(raw[index] ?? "")) {
      index += 1;
    }

    const openChar = raw[index];
    if (openChar === "{") {
      const closeIndex = findMatchingClose(raw, index, "{", "}");
      if (closeIndex < 0 || closeIndex > outerEnd) {
        break;
      }
      spans.push({ start: index, end: closeIndex + 1 });
      index = closeIndex + 1;
      continue;
    }

    if (openChar === "[") {
      const closeIndex = findMatchingClose(raw, index, "[", "]");
      if (closeIndex < 0 || closeIndex > outerEnd) {
        break;
      }
      index = closeIndex + 1;
      continue;
    }

    if (openChar === "\"" || openChar === "'" || openChar === "`") {
      const quote = openChar;
      index += 1;
      let escaped = false;
      while (index < outerEnd) {
        const char = raw[index];
        if (escaped) {
          escaped = false;
        } else if (char === "\\") {
          escaped = true;
        } else if (char === quote) {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }

    while (index < outerEnd && raw[index] !== ",") {
      index += 1;
    }
  }

  return spans;
}

function splitParsedJsonValue(value: unknown, raw: string, sourceStart?: number): SplitImportSourceItem[] {
  if (Array.isArray(value)) {
    const items: SplitImportSourceItem[] = [];
    const itemSpans = jsonArrayItemSpans(raw);
    let objectLikeIndex = 0;
    value.forEach((item) => {
      if (!isJsonImportItem(item)) {
        return;
      }

      const itemSpan = itemSpans[objectLikeIndex];
      objectLikeIndex += 1;
      if (itemSpan) {
        items.push({
          kind: "json",
          source: raw.slice(itemSpan.start, itemSpan.end),
          start: sourceStart == null ? undefined : sourceStart + itemSpan.start,
          end: sourceStart == null ? undefined : sourceStart + itemSpan.end,
        });
        return;
      }

      items.push({
        kind: "json",
        source: JSON.stringify(item, null, 2),
      });
    });
    return items;
  }

  return isObjectLikeJson(value) ? [{ kind: "json", source: raw.trim(), ...trimmedSourceSpan(raw, sourceStart) }] : [];
}

function parseCompleteJsonSource(sourceText: string): SplitImportSourceItem[] | null {
  const trimmed = sourceText.trim();
  if (!trimmed) {
    return null;
  }

  try {
    return splitParsedJsonValue(JSON.parse(trimmed), trimmed, sourceText.indexOf(trimmed));
  } catch {
    return null;
  }
}

function findJsonSourceSpans(sourceText: string): SourceSpan[] {
  const spans: SourceSpan[] = [];
  let index = 0;

  while (index < sourceText.length) {
    const startChar = sourceText[index];
    if (startChar !== "{" && startChar !== "[") {
      index += 1;
      continue;
    }

    const stack = [startChar];
    let inString = false;
    let escaped = false;
    let current = index + 1;

    while (current < sourceText.length) {
      const char = sourceText[current];

      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (char === "\\") {
          escaped = true;
        } else if (char === "\"") {
          inString = false;
        }
        current += 1;
        continue;
      }

      if (char === "\"") {
        inString = true;
        current += 1;
        continue;
      }

      if (char === "{" || char === "[") {
        stack.push(char);
      } else if (char === "}" || char === "]") {
        const open = stack[stack.length - 1];
        if ((char === "}" && open !== "{") || (char === "]" && open !== "[")) {
          break;
        }

        stack.pop();
        if (!stack.length) {
          const end = current + 1;
          const raw = sourceText.slice(index, end);
          try {
            JSON.parse(raw);
            spans.push({ start: index, end });
            index = end;
          } catch {
            index += 1;
          }
          break;
        }
      }

      current += 1;
    }

    if (stack.length) {
      index += 1;
    }
  }

  return spans;
}

function spanOverlaps(spans: SourceSpan[], start: number, end: number) {
  return spans.some((span) => start < span.end && end > span.start);
}

function trimUrlMatch(value: string) {
  return value.replace(/[),.;，。；、]+$/g, "");
}

const falShareUrlPattern =
  /https:\/\/(?:www\.)?fal\.ai\/models\/(?:(?!https?:\/\/)[^\s"'<>`])*?[?&]share=[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:(?!https?:\/\/)[^\s"'<>`])*/gi;
const falShareUrlAtStartPattern =
  /^https:\/\/(?:www\.)?fal\.ai\/models\/(?:(?!https?:\/\/)[^\s"'<>`])*?[?&]share=[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/i;
const xiaoyunqueShareUrlPattern =
  /https:\/\/(?:xyq|xiaoyunque)\.jianying\.com\/replay(?:(?!https?:\/\/)[^\s"'<>`])*?[?&]share_id=[A-Za-z0-9_-]+(?:(?!https?:\/\/)[^\s"'<>`])*/gi;
const xiaoyunqueShareUrlAtStartPattern =
  /^https:\/\/(?:xyq|xiaoyunque)\.jianying\.com\/replay(?:(?!https?:\/\/)[^\s"'<>`])*?[?&]share_id=[A-Za-z0-9_-]+/i;
const sourceBoundaryPattern = /^[\s"'<>`),.;，。；、\]]/;
const malformedAdjacentUrlPattern = /^(?:https?:\/{0,2}|www\.|fal\.ai\/models\/|(?:xyq|xiaoyunque)\.jianying\.com\/replay)/i;

function hasUnsafeImmediateSuffix(sourceText: string, end: number) {
  const rest = sourceText.slice(end);
  if (!rest || sourceBoundaryPattern.test(rest)) {
    return false;
  }

  if (falShareUrlAtStartPattern.test(rest) || xiaoyunqueShareUrlAtStartPattern.test(rest)) {
    return false;
  }

  return malformedAdjacentUrlPattern.test(rest) || /^[A-Za-z0-9]/.test(rest);
}

function supportedShareUrlSource(source: string, sourceText: string, end: number) {
  return (isFalShareUrl(source) || isXiaoyunqueShareUrl(source)) && !hasUnsafeImmediateSuffix(sourceText, end);
}

function shouldKeepTextRemainder(value: string) {
  const trimmed = value.trim();
  const jsonItems = parseCompleteJsonSource(trimmed);
  return !!trimmed && (!!sourceTypeFor(trimmed) || !!jsonItems?.length);
}

function appendTextRemainders(
  sourceText: string,
  occupiedSpans: SourceSpan[],
  items: SplitImportSourceItem[],
) {
  const orderedSpans = [...occupiedSpans].sort((left, right) => left.start - right.start);
  let cursor = 0;

  for (const span of orderedSpans) {
    const rawRemainder = sourceText.slice(cursor, span.start);
    const remainder = rawRemainder.trim();
    if (shouldKeepTextRemainder(remainder)) {
      items.push({ kind: "text", source: remainder, ...trimmedSourceSpan(rawRemainder, cursor) });
    }
    cursor = Math.max(cursor, span.end);
  }

  const rawTail = sourceText.slice(cursor);
  const tail = rawTail.trim();
  if (shouldKeepTextRemainder(tail)) {
    items.push({ kind: "text", source: tail, ...trimmedSourceSpan(rawTail, cursor) });
  }
}

export function splitImportedProjectSources(sourceText: string): SplitImportSourceItem[] {
  const fullJsonItems = parseCompleteJsonSource(sourceText);
  if (fullJsonItems) {
    return fullJsonItems;
  }

  const trimmedSourceText = sourceText.trim();
  if (sourceTypeFor(trimmedSourceText)) {
    return [
      {
        kind: "text",
        source: trimmedSourceText,
        ...trimmedSourceSpan(sourceText),
      },
    ];
  }

  const items: SplitImportSourceItem[] = [];
  const urlItems: SplitImportSourceItem[] = [];
  const occupiedSpans: SourceSpan[] = [];
  const jsonSpans = findJsonSourceSpans(sourceText);

  for (const span of jsonSpans) {
    const raw = sourceText.slice(span.start, span.end);
    const jsonItems = splitParsedJsonValue(JSON.parse(raw), raw, span.start);
    occupiedSpans.push(span);
    if (jsonItems.length) {
      items.push(...jsonItems);
    }
  }

  for (const shareUrlPattern of [falShareUrlPattern, xiaoyunqueShareUrlPattern]) {
    shareUrlPattern.lastIndex = 0;
    let shareMatch: RegExpExecArray | null;
    while ((shareMatch = shareUrlPattern.exec(sourceText))) {
      const source = trimUrlMatch(shareMatch[0]);
      const start = shareMatch.index;
      const end = start + source.length;
      if (!source || spanOverlaps(occupiedSpans, start, end)) {
        continue;
      }

      urlItems.push({
        kind: supportedShareUrlSource(source, sourceText, end) ? "url" : "unsupported-url",
        source,
        start,
        end,
      });
      occupiedSpans.push({ start, end });
    }
  }

  const urlPattern = /https?:\/\/(?:(?!https?:\/\/)[^\s"'<>`])+/gi;
  let match: RegExpExecArray | null;
  while ((match = urlPattern.exec(sourceText))) {
    const source = trimUrlMatch(match[0]);
    if (!source) {
      continue;
    }
    const start = match.index;
    const end = start + source.length;
    if (spanOverlaps(occupiedSpans, start, end)) {
      continue;
    }

    urlItems.push({
      kind: supportedShareUrlSource(source, sourceText, end) ? "url" : "unsupported-url",
      source,
      start,
      end,
    });
    occupiedSpans.push({ start, end });
  }

  items.push(...urlItems.sort((left, right) => (left.start ?? 0) - (right.start ?? 0)));

  if (items.length) {
    appendTextRemainders(sourceText, occupiedSpans, items);
    return items.filter((item) => item.source.trim());
  }

  const trimmed = sourceText.trim();
  return trimmed ? [{ kind: "text", source: trimmed }] : [];
}

export async function parseImportedProjectSources(sourceText: string): Promise<ImportedProjectDraft[]> {
  assertNoImportSecrets(sourceText);
  const items = splitImportedProjectSources(sourceText);
  if (!items.length) {
    throw new Error(t("请输入内容。"));
  }

  return Promise.all(
    items.map((item) => {
      if (item.kind === "unsupported-url") {
        throw new Error(t("不支持的链接"));
      }

      return parseImportedProjectSource(item.source).then((draft) => applyImportedProjectSource([draft], item.source)[0] ?? draft);
    }),
  );
}

export function applyImportedProjectSource(drafts: ImportedProjectDraft[], source: string) {
  const importSource = source.trim();
  if (!importSource) {
    return drafts;
  }

  return drafts.map((draft) => (
    draft.importSource?.trim()
      ? draft
      : {
          ...draft,
          importSource,
        }
  ));
}

export async function importActrlPackage(packagePath: string): Promise<ImportedProjectDraft> {
  const drafts = await importActrlPackageDrafts(packagePath);
  return drafts[0];
}

export async function importActrlPackageDrafts(packagePath: string): Promise<ImportedProjectDraft[]> {
  const trimmedPath = packagePath.trim();
  if (!trimmedPath) {
    throw new Error(t("请选择 .actrl 文件。"));
  }

  const payload = await invoke<ActrlPackageImportPayload>("import_actrl_package", {
    packagePath: trimmedPath,
  });

  const drafts = Array.isArray(payload.drafts) && payload.drafts.length ? payload.drafts : [payload.draft];
  return drafts.filter(Boolean);
}

export async function importJsonFile(jsonPath: string): Promise<ImportedProjectDraft> {
  const trimmedPath = jsonPath.trim();
  if (!trimmedPath) {
    throw new Error(t("请选择 JSON 文件。"));
  }

  const payload = await invoke<ImportJsonFilePayload>("read_import_json_file", {
    path: trimmedPath,
  });
  const content = payload.content.trim();
  if (!content) {
    throw new Error(t("JSON 文件为空。"));
  }

  try {
    JSON.parse(content);
  } catch {
    throw new Error(t("JSON 文件格式不正确。"));
  }

  try {
    return await parseImportedProjectSource(content);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : t("文件内容不符合可导入格式。"));
  }
}

export async function importJsonFileDrafts(jsonPath: string): Promise<ImportedProjectDraft[]> {
  const trimmedPath = jsonPath.trim();
  if (!trimmedPath) {
    throw new Error(t("请选择 JSON 文件。"));
  }

  const payload = await invoke<ImportJsonFilePayload>("read_import_json_file", {
    path: trimmedPath,
  });
  const content = payload.content.trim();
  if (!content) {
    throw new Error(t("JSON 文件为空。"));
  }

  try {
    JSON.parse(content);
  } catch {
    throw new Error(t("JSON 文件格式不正确。"));
  }

  try {
    return await parseImportedProjectSources(content);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : t("文件内容不符合可导入格式。"));
  }
}
