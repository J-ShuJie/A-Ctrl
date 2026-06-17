import { translateActiveAppText as t, translateKnownAppLabel as knownLabel } from "./appLanguage";
import { isRemoteUrl } from "./assetImport";
import { elementAssetSlotLabel } from "./assetGrouping";
import { timingStagesFromJsonPayload } from "./recordTiming";
import type { DetailWordExportBlock, DetailWordExportDocument } from "./workspacePersistence";
import type { AssetAttachment, DetailLayoutItem, GenerationRecord, RecordField } from "../types/library";

export interface DetailWordExportOptions {
  folderPath: string;
  collectionTitle: string;
  formatFullDate: (value: string) => string;
  formatRelativeDate: (value: string) => string;
}

function trimText(value?: string | null) {
  return value?.trim() ?? "";
}

function blockSafeId(value: string) {
  return value.trim().replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "item";
}

function fieldRenderId(field: RecordField) {
  return blockSafeId(field.id || field.key || field.label);
}

function fieldHasContent(field: RecordField): boolean {
  return !!field.value.trim() || !!field.assets?.length || (field.children ?? []).some((child) => fieldHasContent(child));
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

function fallbackFormFields(record: GenerationRecord): RecordField[] {
  return [
    {
      id: "fallback-datetime",
      key: "datetime",
      fieldType: "datetime",
      order: 10,
      label: t("日期和时间"),
      value: record.createdAt,
    },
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

function recordFormFields(record: GenerationRecord) {
  return record.formFields?.length
    ? record.formFields.map((field) => mergeFormFieldContent(field, record.extraFields ?? []))
    : fallbackFormFields(record);
}

function fieldValue(field: RecordField, options: DetailWordExportOptions) {
  if (field.fieldType === "datetime" || field.key === "datetime") {
    return field.value.trim() ? options.formatFullDate(field.value) : "";
  }

  return trimText(field.value);
}

function visibleDetailFields(record: GenerationRecord, fields: RecordField[]) {
  const headerKeys = new Set(["datetime", "model"]);
  const hasFormFieldSnapshot = !!record.formFields?.length;
  const filtered = fields.filter((field) => {
    if (field.key && headerKeys.has(field.key)) {
      return false;
    }

    return hasFormFieldSnapshot || fieldHasContent(field);
  });

  if (hasFormFieldSnapshot) {
    return filtered;
  }

  const elementFields = filtered.filter((field) => /^element\d+$/i.test(field.label.trim()));
  const elementText = elementFields.map((field) => field.value).join("\n");

  return filtered.filter((field) => {
    const label = field.label.trim();
    const value = field.value.trim();

    if (/^elements$/i.test(label) && elementFields.length) {
      return false;
    }

    if (
      elementFields.length &&
      value &&
      elementText.includes(value) &&
      /^(image_urls\[\d+\]|reference_image_urls\[\d+\]|reference_image|input_image|frontal_image_url|参考图\d+)$/i.test(label)
    ) {
      return false;
    }

    return true;
  });
}

function fieldDetailLayoutTargetId(field: RecordField) {
  return field.id || field.key || field.label;
}

function fieldDetailLayoutItemId(field: RecordField) {
  return `field:${fieldDetailLayoutTargetId(field)}`;
}

function detailLayoutKey(item: DetailLayoutItem) {
  if (item.kind === "field") {
    return `field:${item.targetId || item.id.replace(/^field:/, "")}`;
  }

  return item.kind;
}

type DetailExportRow =
  | { kind: "asset-section"; id: string; label: string; assets: AssetAttachment[] }
  | { kind: "timing"; id: string }
  | { kind: "field"; id: string; field: RecordField };

function requestDetailsJson(record: GenerationRecord, fields: RecordField[]) {
  const requestDetailsField = fields.find((field) => field.label.trim().toLowerCase() === "请求详情 json");
  return requestDetailsField?.value ?? record.jsonPayload ?? "";
}

function detailRows(record: GenerationRecord, fields: RecordField[]): DetailExportRow[] {
  const rows: DetailExportRow[] = [];
  const timingStages = timingStagesFromJsonPayload(requestDetailsJson(record, fields));
  const visibleFields = visibleDetailFields(record, fields);

  if (record.inputs.length) {
    rows.push({
      kind: "asset-section",
      id: "inputs",
      label: t("输入素材"),
      assets: record.inputs,
    });
  }

  if (timingStages.length) {
    rows.push({ kind: "timing", id: "timing" });
  }

  for (const field of visibleFields) {
    rows.push({
      kind: "field",
      id: fieldDetailLayoutItemId(field),
      field,
    });
  }

  const rowsById = new Map(rows.map((row) => [row.id, row]));
  const usedIds = new Set<string>();
  const orderedRows: DetailExportRow[] = [];
  const submittedLayout = [...(record.detailLayout ?? [])].sort((left, right) => left.order - right.order);

  for (const item of submittedLayout) {
    const row = rowsById.get(detailLayoutKey(item));
    if (!row || usedIds.has(row.id)) {
      continue;
    }

    usedIds.add(row.id);
    orderedRows.push(row);
  }

  if (record.formFields?.length && submittedLayout.length) {
    return orderedRows;
  }

  for (const row of rows) {
    if (!usedIds.has(row.id)) {
      orderedRows.push(row);
    }
  }

  return orderedRows;
}

function assetFileLabel(asset: AssetAttachment) {
  if (asset.relativePath?.trim()) {
    return asset.relativePath.trim();
  }

  if (asset.embeddedDataBase64?.trim() || asset.embeddedBase64?.trim()) {
    return t("尚未保存");
  }

  if (asset.storage === "internal" && asset.source.trim() && !isRemoteUrl(asset.source)) {
    return asset.source.trim();
  }

  return "";
}

function assetDisplayUrl(asset: AssetAttachment) {
  const originalSource = asset.originalSource?.trim();
  if (originalSource) {
    return originalSource;
  }

  return isRemoteUrl(asset.source) ? asset.source.trim() : "";
}

function assetMetaValue(asset: AssetAttachment) {
  return [asset.size, asset.duration, asset.resolution, asset.mimeType].filter(Boolean).join(" / ");
}

function assetTextValue(asset: AssetAttachment) {
  return asset.embeddedText?.trim() || "";
}

function assetRows(assets: AssetAttachment[]) {
  return assets.map((asset) => [
    knownLabel(elementAssetSlotLabel(asset.name)),
    asset.kind.toUpperCase(),
    asset.status,
    assetFileLabel(asset),
    assetDisplayUrl(asset),
    assetMetaValue(asset),
    assetTextValue(asset),
  ]);
}

function assetTableBlock(id: string, label: string, assets: AssetAttachment[]): DetailWordExportBlock | null {
  if (!assets.length) {
    return null;
  }

  return {
    id,
    kind: "table",
    label,
    headers: [t("名称"), t("类型"), t("状态"), t("文件"), "URL", t("信息"), t("文本")],
    rows: assetRows(assets),
  };
}

function fieldBlocks(field: RecordField, options: DetailWordExportOptions): DetailWordExportBlock[] {
  const id = `field-${fieldRenderId(field)}`;
  const blocks: DetailWordExportBlock[] = [];

  if (field.children?.length) {
    blocks.push({
      id,
      kind: "table",
      label: knownLabel(field.label),
      headers: [t("字段"), t("内容")],
      rows: field.children.map((child) => [knownLabel(child.label), fieldValue(child, options)]),
    });

    for (const child of field.children) {
      const childAssets = child.assets ?? [];
      const childAssetBlock = assetTableBlock(
        `${id}-${fieldRenderId(child)}-assets`,
        `${knownLabel(field.label)} / ${knownLabel(child.label)}`,
        childAssets,
      );
      if (childAssetBlock) {
        blocks.push(childAssetBlock);
      }
    }

    return blocks;
  }

  blocks.push({
    id,
    kind: "field",
    label: knownLabel(field.label),
    value: fieldValue(field, options),
  });

  const assetsBlock = assetTableBlock(`${id}-assets`, `${knownLabel(field.label)} / ${t("文件")}`, field.assets ?? []);
  if (assetsBlock) {
    blocks.push(assetsBlock);
  }

  return blocks;
}

export function buildDetailWordExportDocument(
  record: GenerationRecord,
  options: DetailWordExportOptions,
): DetailWordExportDocument {
  const fields = recordFormFields(record);
  const blocks: DetailWordExportBlock[] = [];
  const summaryRows = [
    [t("项目"), record.title.trim()],
    [t("路径"), options.folderPath.trim()],
    [t("集合"), options.collectionTitle.trim()],
    [t("日期和时间"), record.createdAt.trim() ? options.formatFullDate(record.createdAt) : ""],
    [t("相对时间"), record.createdAt.trim() ? options.formatRelativeDate(record.createdAt) : ""],
    [t("生成模型"), record.model.trim()],
  ].filter((row) => row[1].trim());

  blocks.push({
    id: "summary",
    kind: "table",
    label: t("项目"),
    headers: [t("字段"), t("内容")],
    rows: summaryRows,
  });

  const outputBlock = assetTableBlock("outputs", t("结果"), record.outputs);
  if (outputBlock) {
    blocks.push(outputBlock);
  }

  for (const row of detailRows(record, fields)) {
    if (row.kind === "asset-section") {
      const block = assetTableBlock(row.id, row.label, row.assets);
      if (block) {
        blocks.push(block);
      }
      continue;
    }

    if (row.kind === "timing") {
      const timingStages = timingStagesFromJsonPayload(requestDetailsJson(record, fields));
      blocks.push({
        id: "timing",
        kind: "table",
        label: "Timing",
        headers: [t("阶段"), t("时间"), t("偏移"), t("耗时")],
        rows: timingStages.map((stage) => [
          stage.label,
          stage.timestamp,
          stage.offsetLabel ? `+${stage.offsetLabel}` : "",
          stage.durationLabel,
        ]),
      });
      continue;
    }

    blocks.push(...fieldBlocks(row.field, options));
  }

  return {
    title: record.title.trim() || t("未命名项目"),
    exportedAt: new Date().toISOString(),
    requiredBlockIds: ["summary"],
    blocks,
  };
}
