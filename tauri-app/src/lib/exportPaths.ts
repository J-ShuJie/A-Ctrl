import { translateActiveAppText as t } from "./appLanguage";

function resolveTitle(title: string) {
  return title.trim() ? title : t("未命名");
}

export function sanitizeExportFileName(title: string) {
  const sanitized = resolveTitle(title)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return sanitized || "project";
}

function normalizeExportExtension(extension = "") {
  if (!extension.trim()) {
    return "";
  }

  return extension.startsWith(".") ? extension : `.${extension}`;
}

function stripExportExtension(fileName: string, extension: string) {
  return extension && fileName.toLowerCase().endsWith(extension.toLowerCase())
    ? fileName.slice(0, -extension.length)
    : fileName;
}

function exportNameWithIndex(stem: string, index: number, extension: string) {
  return `${stem}${index === 1 ? "" : ` (${index})`}${extension}`;
}

export function reserveUniqueExportName(
  rawName: string,
  usedNames: Set<string>,
  options: { extension?: string } = {},
) {
  const extension = normalizeExportExtension(options.extension);
  const stem = sanitizeExportFileName(stripExportExtension(rawName, extension));

  for (let index = 1; index < 10000; index += 1) {
    const candidate = exportNameWithIndex(stem, index, extension);
    const key = candidate.toLowerCase();
    if (!usedNames.has(key)) {
      usedNames.add(key);
      return candidate;
    }
  }

  return exportNameWithIndex(stem, 1, extension);
}

export function withFileExtension(path: string, extension: string) {
  return path.toLowerCase().endsWith(extension.toLowerCase()) ? path : `${path}${extension}`;
}

export function formatExportTimestamp(date = new Date()) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  const hour = `${date.getHours()}`.padStart(2, "0");
  const minute = `${date.getMinutes()}`.padStart(2, "0");
  const second = `${date.getSeconds()}`.padStart(2, "0");

  return `${year}${month}${day}${hour}${minute}${second}`;
}

export function joinPath(basePath: string, ...segments: string[]) {
  const separator = basePath.includes("\\") ? "\\" : "/";
  const normalizedBase = basePath.replace(/[\\/]+$/g, "");
  const normalizedSegments = segments
    .map((segment) => segment.replace(/^[\\/]+|[\\/]+$/g, ""))
    .filter(Boolean);

  return [normalizedBase, ...normalizedSegments].filter(Boolean).join(separator);
}

export function createExportTaskId(kind: "package" | "media") {
  return `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function clampProgress(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(value)));
}

export function buildExportEntityName(title: string, model: string, date = new Date()) {
  const safeTitle = sanitizeExportFileName(title);
  const safeModel = sanitizeExportFileName(model.trim() || t("未指定模型"));
  return `${safeTitle}_${safeModel}_${formatExportTimestamp(date)}`;
}

export function buildDefaultPackageExportPath(baseDirectory: string, title: string, model: string, date = new Date()) {
  const fileName = `${buildExportEntityName(title, model, date)}.actrl`;
  if (!baseDirectory) {
    return fileName;
  }

  return joinPath(baseDirectory, fileName);
}

export function buildDefaultMediaExportPath(baseDirectory: string, title: string, model: string, date = new Date()) {
  const name = buildExportEntityName(title, model, date);
  if (!baseDirectory) {
    return name;
  }

  return joinPath(baseDirectory, name);
}

export function buildDefaultWordExportPath(baseDirectory: string, title: string, model: string, date = new Date()) {
  const fileName = `${buildExportEntityName(title, model, date)}.docx`;
  if (!baseDirectory) {
    return fileName;
  }

  return joinPath(baseDirectory, fileName);
}
