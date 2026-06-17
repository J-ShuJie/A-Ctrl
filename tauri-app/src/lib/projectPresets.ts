import type { ProjectPreset, ProjectPresetFieldKey, ProjectPresetItemLayout } from "../types/library";

export const BASIC_PROJECT_PRESET_ID = "builtin-basic-preset";

export const PROJECT_PRESET_FIELDS: Array<{ key: ProjectPresetFieldKey; label: string; defaultLabel?: string }> = [
  { key: "datetime", label: "日期和时间" },
  { key: "model", label: "生成模型" },
  { key: "resultAssets", label: "结果" },
  { key: "customFields", label: "自定义条目" },
];

export const PROJECT_PRESET_ENTRY_TEMPLATES = [
  { key: "platform", label: "平台" },
  { key: "prompt", label: "提示词" },
  { key: "duration", label: "时长" },
  { key: "costLabel", label: "花费" },
  { key: "sourceAccount", label: "来源账户" },
  { key: "requestId", label: "请求编号" },
  { key: "generationElapsed", label: "生成耗时" },
  { key: "endpoint", label: "接口端点" },
  { key: "statusCode", label: "状态码" },
  { key: "runnerId", label: "运行编号" },
  { key: "jsonPayload", label: "请求详情 JSON" },
] as const;

export type ProjectPresetEntryTemplateKey = (typeof PROJECT_PRESET_ENTRY_TEMPLATES)[number]["key"];

export const BASIC_PROJECT_PRESET: ProjectPreset = {
  id: BASIC_PROJECT_PRESET_ID,
  name: "基础预案",
  builtin: true,
  enabledFields: ["datetime", "model", "resultAssets", "customFields"],
  defaults: {},
  customFields: [],
  createdAt: "2024-01-01T00:00:00.000Z",
  updatedAt: "2024-01-01T00:00:00.000Z",
};

export function cloneProjectPreset(preset: ProjectPreset): ProjectPreset {
  return JSON.parse(JSON.stringify(preset)) as ProjectPreset;
}

export function isProjectPresetFieldEnabled(preset: ProjectPreset | null | undefined, field: ProjectPresetFieldKey) {
  return !preset || preset.enabledFields.includes(field);
}

function normalizePresetCustomFields(fields: ProjectPreset["customFields"], level = 0): ProjectPreset["customFields"] {
  return fields.map((field, index) => {
    const children = level === 0 ? normalizePresetCustomFields(field.children ?? [], level + 1) : [];

    return {
      id: field.id?.trim() || `preset-field-${Date.now().toString(36)}-${index}`,
      label: field.label?.trim() || "自定义条目",
      value: children.length ? "" : field.value ?? "",
      children: children.length ? children : undefined,
    };
  });
}

function presetItemLayoutKey(item: ProjectPresetItemLayout) {
  return `custom:${item.targetId ?? item.id.replace(/^custom:/, "")}`;
}

function normalizePresetItemLayout(
  preset: ProjectPreset,
  enabledFields: ProjectPresetFieldKey[],
  customFields: ProjectPreset["customFields"],
): ProjectPresetItemLayout[] | undefined {
  const candidates: ProjectPresetItemLayout[] = [];

  if (enabledFields.includes("customFields")) {
    customFields.forEach((field) => {
      candidates.push({
        id: `custom:${field.id}`,
        kind: "customField",
        targetId: field.id,
        order: candidates.length + 1,
      });
    });
  }

  if (!candidates.length) {
    return undefined;
  }

  const candidatesByKey = new Map(candidates.map((item) => [presetItemLayoutKey(item), item]));
  const usedKeys = new Set<string>();
  const orderedItems: ProjectPresetItemLayout[] = [];

  [...(preset.itemLayout ?? [])]
    .sort((left, right) => left.order - right.order)
    .forEach((item) => {
      const key = presetItemLayoutKey(item);
      const candidate = candidatesByKey.get(key);
      if (!candidate || usedKeys.has(key)) {
        return;
      }

      usedKeys.add(key);
      orderedItems.push(candidate);
    });

  for (const candidate of candidates) {
    const key = presetItemLayoutKey(candidate);
    if (!usedKeys.has(key)) {
      usedKeys.add(key);
      orderedItems.push(candidate);
    }
  }

  return orderedItems.map((item, index) => ({ ...item, order: index + 1 }));
}

export function normalizeProjectPreset(preset: ProjectPreset): ProjectPreset {
  const validFieldKeys = new Set(PROJECT_PRESET_FIELDS.map((field) => field.key));
  const requiredFieldKeys: ProjectPresetFieldKey[] = ["datetime", "model", "resultAssets", "customFields"];
  const usedFieldKeys = new Set<ProjectPresetFieldKey>();
  const enabledFields = [...requiredFieldKeys, ...preset.enabledFields].filter((field) => {
    if (!validFieldKeys.has(field) || usedFieldKeys.has(field)) {
      return false;
    }

    usedFieldKeys.add(field);
    return true;
  });
  const now = new Date().toISOString();
  const customFields = normalizePresetCustomFields(preset.customFields ?? []);

  return {
    ...preset,
    id: preset.id.trim(),
    name: preset.name.trim() || "未命名预案",
    builtin: preset.builtin || undefined,
    isDefault: preset.isDefault || undefined,
    enabledFields,
    defaults: Object.fromEntries(
      Object.entries(preset.defaults ?? {})
        .filter(([key]) => validFieldKeys.has(key as ProjectPresetFieldKey))
        .map(([key, value]) => [key, String(value ?? "")]),
    ) as ProjectPreset["defaults"],
    customFields,
    itemLayout: normalizePresetItemLayout(preset, enabledFields, customFields),
    createdAt: preset.createdAt?.trim() || now,
    updatedAt: now,
  };
}
