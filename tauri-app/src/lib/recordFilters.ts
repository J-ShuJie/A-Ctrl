import type { FilterFieldOption, RecordFilterFieldEntry, RecordFilters } from "../types/filtering";
import { getActiveAppLanguage, getAppLocale, translateActiveAppText as t, translateKnownAppLabel } from "./appLanguage";
import type { GenerationRecord, RecordField } from "../types/library";

export const EMPTY_FILTER_VALUE = "__actrl_empty__";

export function createEmptyRecordFilters(): RecordFilters {
  return {
    dateFrom: "",
    dateTo: "",
    fieldValues: {},
  };
}

export function cloneRecordFilters(filters: RecordFilters): RecordFilters {
  return {
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    fieldValues: Object.fromEntries(
      Object.entries(filters.fieldValues ?? {}).map(([key, values]) => [key, [...values]]),
    ),
  };
}

export function recordMatchesKeyword(record: GenerationRecord, keyword: string) {
  if (!keyword) {
    return true;
  }

  return [
    record.title,
    record.model,
    record.tags.join(" "),
    ...flattenRecordFields(record.formFields?.length ? record.formFields : record.extraFields).flatMap((field) => [
      field.label,
      field.value,
      ...(field.assets ?? []).flatMap((asset) => [asset.name, asset.source, asset.originalSource ?? ""]),
    ]),
  ]
    .join(" ")
    .toLowerCase()
    .includes(keyword);
}

function flattenRecordFields(fields: RecordField[]): RecordField[] {
  return fields.flatMap((field) => [field, ...(field.children ? flattenRecordFields(field.children) : [])]);
}

function normalizeFieldKey(value: string) {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "_")
    .replace(/^_+|_+$/g, "");

  return normalized || "field";
}

function fallbackFormFields(record: GenerationRecord): RecordField[] {
  return [
    {
      id: "fallback-model",
      key: "model",
      fieldType: "text",
      order: 20,
      label: t("生成模型"),
      value: record.model,
    },
    ...record.extraFields,
  ];
}

function normalizedFieldMatch(value?: string | null) {
  return value?.trim().toLowerCase() ?? "";
}

function matchingExtraField(field: RecordField, candidates: RecordField[]) {
  return candidates.find((candidate) => {
    if (field.id && candidate.id === field.id) {
      return true;
    }

    const fieldKey = normalizedFieldMatch(field.key);
    if (fieldKey && fieldKey === normalizedFieldMatch(candidate.key)) {
      return true;
    }

    return normalizedFieldMatch(field.label) === normalizedFieldMatch(candidate.label);
  });
}

function mergeFormFieldContent(field: RecordField, candidates: RecordField[]): RecordField {
  const matched = matchingExtraField(field, candidates);
  const matchedChildren = matched?.children ?? [];
  const children = field.children?.map((child) => mergeFormFieldContent(child, matchedChildren));

  return {
    ...field,
    assets: field.assets?.length ? field.assets : matched?.assets,
    children,
  };
}

function recordFormFields(record: GenerationRecord) {
  return record.formFields?.length
    ? record.formFields.map((field) => mergeFormFieldContent(field, record.extraFields))
    : fallbackFormFields(record);
}

function fieldEntryKey(field: RecordField) {
  return field.key?.trim() || normalizeFieldKey(field.label);
}

function fieldEntryLabel(field: RecordField) {
  return translateKnownAppLabel(field.label.trim() || field.key?.trim() || t("字段"));
}

function ownFieldValues(field: RecordField) {
  const values = [
    field.value,
    ...(field.assets ?? []).flatMap((asset) => [asset.name, asset.originalFileName ?? ""]),
  ]
    .map((value) => value.trim())
    .filter(Boolean);

  return Array.from(new Set(values));
}

function fieldContentValues(field: RecordField): string[] {
  const values = ownFieldValues(field);

  for (const child of field.children ?? []) {
    const childLabel = fieldEntryLabel(child);
    if (childLabel) {
      values.push(childLabel);
    }
    values.push(...fieldContentValues(child));
  }

  return Array.from(new Set(values));
}

function emptyValueLabel(fieldKey: string, fieldLabel: string) {
  return fieldKey === "model" ? t("无模型") : t("无{field}", { field: fieldLabel });
}

function collectRecordFilterFieldEntries(field: RecordField, entries: RecordFilterFieldEntry[]) {
  const key = fieldEntryKey(field);
  const label = fieldEntryLabel(field);

  if (key === "datetime") {
    return;
  }

  entries.push({
    key,
    label,
    values: fieldContentValues(field),
  });
}

export function recordFilterFieldEntries(record: GenerationRecord): RecordFilterFieldEntry[] {
  const entries: RecordFilterFieldEntry[] = [];

  for (const field of recordFormFields(record)) {
    collectRecordFilterFieldEntries(field, entries);
  }

  return entries;
}

function formatFilterDateSummary(value: string) {
  if (!value) {
    return "";
  }

  return new Intl.DateTimeFormat(getAppLocale(getActiveAppLanguage()), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function selectedFieldValues(filters: RecordFilters) {
  return Object.entries(filters.fieldValues ?? {}).filter(([, values]) => values.length > 0);
}

export function countActiveFilters(filters: RecordFilters) {
  let count = 0;
  count += filters.dateFrom || filters.dateTo ? 1 : 0;
  for (const [, values] of selectedFieldValues(filters)) {
    count += values.length;
  }
  return count;
}

export function buildFilterFieldOptions(records: GenerationRecord[]): FilterFieldOption[] {
  const fieldMap = new Map<string, { label: string; scope: "built_in" | "custom" }>();

  for (const record of records) {
    for (const entry of recordFilterFieldEntries(record)) {
      if (!fieldMap.has(entry.key)) {
        fieldMap.set(entry.key, {
          label: entry.label,
          scope: entry.key === "model" ? "built_in" : "custom",
        });
      }
    }
  }

  return [...fieldMap.entries()]
    .map(([key, field]) => {
      const counts = new Map<string, number>([[EMPTY_FILTER_VALUE, 0]]);
      for (const record of records) {
        const entry = recordFilterFieldEntries(record).find((candidate) => candidate.key === key);
        const values = entry?.values ?? [];
        const uniqueValues = new Set(values.length ? values : [EMPTY_FILTER_VALUE]);
        for (const value of uniqueValues) {
          counts.set(value, (counts.get(value) ?? 0) + 1);
        }
      }

      const values = [...counts.entries()]
        .map(([value, count]) => ({
          value,
          label: value === EMPTY_FILTER_VALUE ? emptyValueLabel(key, field.label) : value,
          count,
        }))
        .sort((left, right) => {
          if (left.value === EMPTY_FILTER_VALUE) {
            return -1;
          }
          if (right.value === EMPTY_FILTER_VALUE) {
            return 1;
          }
          return left.label.localeCompare(right.label, getAppLocale(getActiveAppLanguage()));
        });

      return {
        key,
        label: field.label,
        scope: field.scope,
        values,
      };
    })
    .sort((left, right) => {
      if (left.key === "model") {
        return -1;
      }
      if (right.key === "model") {
        return 1;
      }
      return left.label.localeCompare(right.label, getAppLocale(getActiveAppLanguage()));
    });
}

export function buildActiveFilterSummary(filters: RecordFilters, fieldOptions: FilterFieldOption[]) {
  const items: string[] = [];

  if (filters.dateFrom || filters.dateTo) {
    const fromLabel = filters.dateFrom ? formatFilterDateSummary(filters.dateFrom) : t("开始");
    const toLabel = filters.dateTo ? formatFilterDateSummary(filters.dateTo) : t("现在");
    items.push(t("时间：{from} 至 {to}", { from: fromLabel, to: toLabel }));
  }

  const fieldMap = new Map(fieldOptions.map((field) => [field.key, field]));
  for (const [fieldKey, values] of selectedFieldValues(filters)) {
    const field = fieldMap.get(fieldKey);
    if (!field) {
      continue;
    }

    const valueMap = new Map(field.values.map((value) => [value.value, value.label]));
    const separator = getActiveAppLanguage() === "zh-CN" ? "、" : ", ";
    const labels = values.map((value) => valueMap.get(value) ?? value).join(separator);
    if (labels) {
      items.push(t("{label}：{values}", { label: translateKnownAppLabel(field.label), values: labels }));
    }
  }

  return items;
}

function recordValuesByField(record: GenerationRecord, fieldKey: string) {
  const entry = recordFilterFieldEntries(record).find((candidate) => candidate.key === fieldKey);
  const values = entry?.values.filter((value) => value.trim()) ?? [];

  return values.length ? Array.from(new Set(values)) : [EMPTY_FILTER_VALUE];
}

function recordMatchesSelectedValues(record: GenerationRecord, fieldKey: string, selectedValues: string[]) {
  if (!selectedValues.length) {
    return true;
  }

  const recordValues = new Set(recordValuesByField(record, fieldKey));
  return selectedValues.some((value) => recordValues.has(value));
}

export function recordMatchesFilters(record: GenerationRecord, filters: RecordFilters) {
  const createdAt = Date.parse(record.createdAt);
  if (filters.dateFrom) {
    const fromTime = Date.parse(filters.dateFrom);
    if (!Number.isNaN(fromTime) && createdAt < fromTime) {
      return false;
    }
  }

  if (filters.dateTo) {
    const toTime = Date.parse(filters.dateTo);
    if (!Number.isNaN(toTime) && createdAt > toTime) {
      return false;
    }
  }

  for (const [fieldKey, values] of selectedFieldValues(filters)) {
    if (!recordMatchesSelectedValues(record, fieldKey, values)) {
      return false;
    }
  }

  return true;
}
