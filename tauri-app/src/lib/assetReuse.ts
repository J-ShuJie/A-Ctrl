import type { AssetAttachment, GenerationRecord, RecordField } from "../types/library";

export type AssetReuseLocation = "input" | "output" | "field";
export type AssetReuseConfidence = "strong" | "medium";

export interface AssetReuseRecordContext {
  folderPath?: string;
  collectionTitle?: string;
}

export interface AssetReuseOccurrence {
  id: string;
  recordId: string;
  recordTitle: string;
  recordCreatedAt: string;
  sessionId: string;
  folderPath: string;
  collectionTitle: string;
  location: AssetReuseLocation;
  locationLabel: string;
  fieldId?: string;
  fieldLabel?: string;
  asset: AssetAttachment;
}

export interface AssetReuseGroup {
  id: string;
  key: string;
  confidence: AssetReuseConfidence;
  label: string;
  kind: AssetAttachment["kind"];
  occurrenceCount: number;
  recordCount: number;
  inputCount: number;
  outputCount: number;
  fieldCount: number;
  latestUsedAt: string;
  occurrences: AssetReuseOccurrence[];
}

export interface AssetReuseIndex {
  groups: AssetReuseGroup[];
  groupByOccurrenceId: Record<string, AssetReuseGroup>;
}

export interface BuildAssetReuseIndexOptions {
  includeRecord?: (record: GenerationRecord) => boolean;
  recordContext?: (record: GenerationRecord) => AssetReuseRecordContext;
}

type AssetReuseKeyCandidate = {
  key: string;
  confidence: AssetReuseConfidence;
};

function normalizedText(value?: string | null) {
  return value?.trim() ?? "";
}

function normalizedLowerText(value?: string | null) {
  return normalizedText(value).toLowerCase();
}

function normalizedRemoteUrl(value?: string | null) {
  const trimmed = normalizedText(value);
  if (!/^https?:\/\//i.test(trimmed)) {
    return "";
  }

  try {
    const url = new URL(trimmed);
    url.protocol = url.protocol.toLowerCase();
    url.hostname = url.hostname.toLowerCase();
    return url.toString();
  } catch {
    return trimmed;
  }
}

function occurrenceId(
  recordId: string,
  location: AssetReuseLocation,
  assetId: string,
  fieldId = "",
) {
  return [recordId, location, fieldId, assetId].join("::");
}

export function assetReuseOccurrenceId(
  recordId: string,
  location: AssetReuseLocation,
  assetId: string,
  fieldId = "",
) {
  return occurrenceId(recordId, location, assetId, fieldId);
}

function recordFieldId(field: RecordField, indexPath: number[]) {
  return field.id?.trim() || field.key?.trim() || field.label.trim() || `field-${indexPath.join("-")}`;
}

function flattenFieldAssetOccurrences(
  record: GenerationRecord,
  fields: RecordField[],
  context: AssetReuseRecordContext,
  indexPath: number[] = [],
): AssetReuseOccurrence[] {
  const occurrences: AssetReuseOccurrence[] = [];

  fields.forEach((field, index) => {
    const fieldPath = [...indexPath, index + 1];
    const fieldId = recordFieldId(field, fieldPath);
    const fieldLabel = field.label.trim() || field.key?.trim() || "";

    for (const asset of field.assets ?? []) {
      occurrences.push({
        id: occurrenceId(record.id, "field", asset.id, fieldId),
        recordId: record.id,
        recordTitle: record.title,
        recordCreatedAt: record.createdAt,
        sessionId: record.sessionId,
        folderPath: context.folderPath ?? "",
        collectionTitle: context.collectionTitle ?? "",
        location: "field",
        locationLabel: fieldLabel,
        fieldId,
        fieldLabel,
        asset,
      });
    }

    occurrences.push(...flattenFieldAssetOccurrences(record, field.children ?? [], context, fieldPath));
  });

  return occurrences;
}

function collectRecordAssetOccurrences(
  record: GenerationRecord,
  context: AssetReuseRecordContext,
): AssetReuseOccurrence[] {
  const occurrences: AssetReuseOccurrence[] = [];

  for (const asset of record.inputs) {
    occurrences.push({
      id: occurrenceId(record.id, "input", asset.id),
      recordId: record.id,
      recordTitle: record.title,
      recordCreatedAt: record.createdAt,
      sessionId: record.sessionId,
      folderPath: context.folderPath ?? "",
      collectionTitle: context.collectionTitle ?? "",
      location: "input",
      locationLabel: "输入素材",
      asset,
    });
  }

  for (const asset of record.outputs) {
    occurrences.push({
      id: occurrenceId(record.id, "output", asset.id),
      recordId: record.id,
      recordTitle: record.title,
      recordCreatedAt: record.createdAt,
      sessionId: record.sessionId,
      folderPath: context.folderPath ?? "",
      collectionTitle: context.collectionTitle ?? "",
      location: "output",
      locationLabel: "结果",
      asset,
    });
  }

  const fields = record.formFields?.length ? record.formFields : record.extraFields;
  occurrences.push(...flattenFieldAssetOccurrences(record, fields, context));

  return occurrences;
}

function bestReuseKey(asset: AssetAttachment): AssetReuseKeyCandidate | null {
  const checksum = normalizedLowerText(asset.checksum);
  if (checksum) {
    return {
      key: `checksum:${asset.kind}:${checksum}`,
      confidence: "strong",
    };
  }

  const originalSourceUrl = normalizedRemoteUrl(asset.originalSource);
  if (originalSourceUrl) {
    return {
      key: `url:${asset.kind}:${originalSourceUrl}`,
      confidence: "strong",
    };
  }

  const sourceUrl = normalizedRemoteUrl(asset.source);
  if (sourceUrl) {
    return {
      key: `url:${asset.kind}:${sourceUrl}`,
      confidence: "strong",
    };
  }

  const embeddedData = normalizedText(asset.embeddedDataBase64 || asset.embeddedBase64);
  if (embeddedData) {
    return {
      key: `embedded:${asset.kind}:${embeddedData}`,
      confidence: "strong",
    };
  }

  const originalFileName = normalizedLowerText(asset.originalFileName);
  if (originalFileName && typeof asset.sizeBytes === "number" && Number.isFinite(asset.sizeBytes) && asset.sizeBytes > 0) {
    const mediaMeta = [asset.mimeType, asset.resolution, asset.duration]
      .map((value) => normalizedLowerText(value))
      .filter(Boolean)
      .join("|");
    return {
      key: `file:${asset.kind}:${originalFileName}:${asset.sizeBytes}:${mediaMeta}`,
      confidence: "medium",
    };
  }

  return null;
}

function groupLabel(occurrences: AssetReuseOccurrence[]) {
  const representative = occurrences[0]?.asset;
  return (
    normalizedText(representative?.name) ||
    normalizedText(representative?.originalFileName) ||
    normalizedText(representative?.source).split(/[\\/]/).pop() ||
    "未命名素材"
  );
}

function latestDate(occurrences: AssetReuseOccurrence[]) {
  return occurrences.reduce((latest, occurrence) => {
    if (!latest) {
      return occurrence.recordCreatedAt;
    }

    return Date.parse(occurrence.recordCreatedAt) > Date.parse(latest) ? occurrence.recordCreatedAt : latest;
  }, "");
}

function compareGroups(left: AssetReuseGroup, right: AssetReuseGroup) {
  const recordCountDiff = right.recordCount - left.recordCount;
  if (recordCountDiff !== 0) {
    return recordCountDiff;
  }

  const occurrenceDiff = right.occurrenceCount - left.occurrenceCount;
  if (occurrenceDiff !== 0) {
    return occurrenceDiff;
  }

  return Date.parse(right.latestUsedAt) - Date.parse(left.latestUsedAt);
}

export function buildAssetReuseIndex(
  records: GenerationRecord[],
  options: BuildAssetReuseIndexOptions = {},
): AssetReuseIndex {
  const occurrencesByKey = new Map<string, { confidence: AssetReuseConfidence; occurrences: AssetReuseOccurrence[] }>();

  for (const record of records) {
    if (options.includeRecord && !options.includeRecord(record)) {
      continue;
    }

    const context = options.recordContext?.(record) ?? {};
    for (const occurrence of collectRecordAssetOccurrences(record, context)) {
      const key = bestReuseKey(occurrence.asset);
      if (!key) {
        continue;
      }

      const entry = occurrencesByKey.get(key.key) ?? {
        confidence: key.confidence,
        occurrences: [],
      };
      entry.occurrences.push(occurrence);
      occurrencesByKey.set(key.key, entry);
    }
  }

  const groups: AssetReuseGroup[] = [];
  for (const [key, entry] of occurrencesByKey.entries()) {
    const recordIds = new Set(entry.occurrences.map((occurrence) => occurrence.recordId));
    if (recordIds.size < 2 && entry.occurrences.length < 2) {
      continue;
    }

    const inputCount = entry.occurrences.filter((occurrence) => occurrence.location === "input").length;
    const outputCount = entry.occurrences.filter((occurrence) => occurrence.location === "output").length;
    const fieldCount = entry.occurrences.filter((occurrence) => occurrence.location === "field").length;

    groups.push({
      id: key,
      key,
      confidence: entry.confidence,
      label: groupLabel(entry.occurrences),
      kind: entry.occurrences[0]?.asset.kind ?? "image",
      occurrenceCount: entry.occurrences.length,
      recordCount: recordIds.size,
      inputCount,
      outputCount,
      fieldCount,
      latestUsedAt: latestDate(entry.occurrences),
      occurrences: [...entry.occurrences].sort(
        (left, right) => Date.parse(right.recordCreatedAt) - Date.parse(left.recordCreatedAt),
      ),
    });
  }

  groups.sort(compareGroups);

  const groupByOccurrenceId: Record<string, AssetReuseGroup> = {};
  for (const group of groups) {
    for (const occurrence of group.occurrences) {
      groupByOccurrenceId[occurrence.id] = group;
    }
  }

  return {
    groups,
    groupByOccurrenceId,
  };
}
