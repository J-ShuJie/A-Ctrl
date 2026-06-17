import type { AddProjectAssetDraft, AddProjectFieldDraft, AddProjectSubmitPayload } from "../types/appUi";
import type { AssetAttachment, GenerationRecord, RecordField } from "../types/library";

type DuplicateAsset = Pick<
  AssetAttachment | AddProjectAssetDraft,
  | "kind"
  | "source"
  | "originalSource"
  | "checksum"
  | "embeddedBase64"
  | "embeddedDataBase64"
  | "embeddedText"
  | "originalFileName"
  | "relativePath"
  | "size"
  | "sizeBytes"
  | "mimeType"
  | "resolution"
  | "duration"
>;

type DuplicateField = Pick<
  RecordField | AddProjectFieldDraft,
  "key" | "fieldType" | "label" | "value" | "originalValue" | "assets" | "children"
>;

export interface DuplicateProjectContext {
  folderId?: string;
  folderPath?: string;
  collectionTitle?: string;
  importSource?: string;
}

export interface DuplicateProjectCandidate {
  id: string;
  title: string;
  createdAt: string;
  folderId: string;
  folderPath: string;
  collectionTitle: string;
  requestId: string;
  endpoint: string;
  runnerId: string;
  platform: string;
  model: string;
  prompt: string;
  duration: string;
  generationElapsed: string;
  sourceAccount: string;
  statusCode: string;
  costLabel: string;
  costUsd?: number;
  jsonPayload: string;
  importSource: string;
  resultAssets: DuplicateAsset[];
  promptAssets: DuplicateAsset[];
  customFields: DuplicateField[];
  formFields: DuplicateField[];
  fieldLabels: Record<string, string>;
}

export interface ProjectDuplicateGroup {
  id: string;
  key: string;
  kind: "exact" | "result";
  records: DuplicateProjectCandidate[];
}

export interface ProjectDuplicateIndex {
  exactGroups: ProjectDuplicateGroup[];
  resultGroups: ProjectDuplicateGroup[];
}

function normalizeText(value?: string | null) {
  return value?.trim() ?? "";
}

function normalizeLowerText(value?: string | null) {
  return normalizeText(value).toLowerCase();
}

function normalizeRemoteUrl(value?: string | null) {
  const trimmed = normalizeText(value);
  if (!/^https?:\/\//i.test(trimmed)) {
    return "";
  }

  try {
    const url = new URL(trimmed);
    url.protocol = url.protocol.toLowerCase();
    url.hostname = url.hostname.toLowerCase();
    url.hash = "";
    return url.toString();
  } catch {
    return trimmed;
  }
}

function normalizeImportSource(value?: string | null) {
  const remoteUrl = normalizeRemoteUrl(value);
  return remoteUrl || normalizeText(value);
}

function normalizeJsonText(value?: string | null) {
  const trimmed = normalizeText(value);
  if (!trimmed) {
    return "";
  }

  try {
    return stableStringify(JSON.parse(trimmed));
  } catch {
    return trimmed;
  }
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
}

function hashText(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function normalizedAsset(asset: DuplicateAsset) {
  return {
    kind: asset.kind,
    source: normalizeImportSource(asset.source),
    originalSource: normalizeImportSource(asset.originalSource),
    checksum: normalizeLowerText(asset.checksum),
    embeddedBase64: normalizeText(asset.embeddedDataBase64 || asset.embeddedBase64),
    embeddedText: normalizeText(asset.embeddedText),
    originalFileName: normalizeLowerText(asset.originalFileName),
    sizeBytes: typeof asset.sizeBytes === "number" && Number.isFinite(asset.sizeBytes) ? asset.sizeBytes : undefined,
    mimeType: normalizeLowerText(asset.mimeType),
    resolution: normalizeLowerText(asset.resolution),
    duration: normalizeLowerText(asset.duration),
  };
}

function normalizedAssetKey(asset: DuplicateAsset) {
  return stableStringify(normalizedAsset(asset));
}

function normalizedAssetList(assets: DuplicateAsset[]) {
  return assets.map(normalizedAssetKey).sort();
}

function normalizedField(field: DuplicateField): unknown {
  return {
    key: normalizeLowerText(field.key),
    fieldType: normalizeLowerText(field.fieldType),
    label: normalizeText(field.label),
    value: normalizeText(field.value),
    originalValue: normalizeText(field.originalValue),
    assets: normalizedAssetList((field.assets ?? []) as DuplicateAsset[]),
    children: (field.children ?? []).map((child) => normalizedField(child as DuplicateField)),
  };
}

function sortedFieldLabels(labels: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(labels)
      .map(([key, value]) => [normalizeLowerText(key), normalizeText(value)] as const)
      .filter(([key, value]) => key || value)
      .sort(([left], [right]) => left.localeCompare(right)),
  );
}

function exactSignature(project: DuplicateProjectCandidate) {
  return stableStringify({
    requestId: normalizeText(project.requestId),
    endpoint: normalizeLowerText(project.endpoint),
    runnerId: normalizeText(project.runnerId),
    platform: normalizeLowerText(project.platform),
    model: normalizeText(project.model),
    prompt: normalizeText(project.prompt),
    duration: normalizeText(project.duration),
    generationElapsed: normalizeText(project.generationElapsed),
    sourceAccount: normalizeText(project.sourceAccount),
    statusCode: normalizeText(project.statusCode),
    costLabel: normalizeText(project.costLabel),
    costUsd: typeof project.costUsd === "number" && Number.isFinite(project.costUsd) ? project.costUsd : undefined,
    jsonPayload: normalizeJsonText(project.jsonPayload),
    resultAssets: normalizedAssetList(project.resultAssets),
    promptAssets: normalizedAssetList(project.promptAssets),
    customFields: project.customFields.map(normalizedField),
    formFields: project.formFields.map(normalizedField),
    fieldLabels: sortedFieldLabels(project.fieldLabels),
  });
}

function assetHasStrongIdentity(asset: DuplicateAsset) {
  return !!(
    normalizeLowerText(asset.checksum) ||
    normalizeRemoteUrl(asset.originalSource) ||
    normalizeRemoteUrl(asset.source) ||
    normalizeText(asset.embeddedDataBase64 || asset.embeddedBase64)
  );
}

function fieldHasStrongIdentity(field: DuplicateField): boolean {
  return (
    ((field.assets ?? []) as DuplicateAsset[]).some(assetHasStrongIdentity) ||
    (field.children ?? []).some((child) => fieldHasStrongIdentity(child as DuplicateField))
  );
}

function hasProjectSignatureEvidence(project: DuplicateProjectCandidate) {
  return (
    project.resultAssets.some(assetHasStrongIdentity) ||
    project.promptAssets.some(assetHasStrongIdentity) ||
    project.customFields.some(fieldHasStrongIdentity) ||
    project.formFields.some(fieldHasStrongIdentity)
  );
}

function identityKeys(project: DuplicateProjectCandidate) {
  const keys = new Set<string>();
  const importSource = normalizeImportSource(project.importSource);
  if (importSource) {
    keys.add(`import:${importSource}`);
  }

  const endpoint = normalizeLowerText(project.endpoint || project.model);
  const requestId = normalizeText(project.requestId);
  if (requestId) {
    keys.add(`request:${endpoint}:${requestId}`);
  }

  const runnerId = normalizeText(project.runnerId);
  if (runnerId) {
    keys.add(`runner:${endpoint}:${runnerId}`);
  }

  const jsonPayload = normalizeJsonText(project.jsonPayload);
  if (jsonPayload) {
    keys.add(`json:${hashText(jsonPayload)}`);
  }

  if (hasProjectSignatureEvidence(project)) {
    keys.add(`project:${hashText(exactSignature(project))}`);
  }
  return [...keys];
}

function resultAssetKeys(project: DuplicateProjectCandidate) {
  const keys = new Set<string>();
  for (const asset of project.resultAssets) {
    const checksum = normalizeLowerText(asset.checksum);
    if (checksum) {
      keys.add(`checksum:${asset.kind}:${checksum}`);
      continue;
    }

    const originalSource = normalizeRemoteUrl(asset.originalSource);
    if (originalSource) {
      keys.add(`url:${asset.kind}:${originalSource}`);
      continue;
    }

    const source = normalizeRemoteUrl(asset.source);
    if (source) {
      keys.add(`url:${asset.kind}:${source}`);
      continue;
    }

    const embedded = normalizeText(asset.embeddedDataBase64 || asset.embeddedBase64);
    if (embedded) {
      keys.add(`embedded:${asset.kind}:${hashText(embedded)}`);
    }
  }
  return [...keys];
}

function compareCandidates(left: DuplicateProjectCandidate, right: DuplicateProjectCandidate) {
  return Date.parse(right.createdAt) - Date.parse(left.createdAt) || left.title.localeCompare(right.title);
}

function groupId(kind: ProjectDuplicateGroup["kind"], key: string, records: DuplicateProjectCandidate[]) {
  return `${kind}:${hashText(`${key}:${records.map((record) => record.id).sort().join("|")}`)}`;
}

function buildGroups(
  projects: DuplicateProjectCandidate[],
  keysForProject: (project: DuplicateProjectCandidate) => string[],
  kind: ProjectDuplicateGroup["kind"],
) {
  const byKey = new Map<string, DuplicateProjectCandidate[]>();
  for (const project of projects) {
    for (const key of keysForProject(project)) {
      const group = byKey.get(key) ?? [];
      group.push(project);
      byKey.set(key, group);
    }
  }

  const groups: ProjectDuplicateGroup[] = [];
  const seenRecordSets = new Set<string>();
  for (const [key, records] of byKey.entries()) {
    const uniqueRecords = [...new Map(records.map((record) => [record.id, record])).values()];
    if (uniqueRecords.length < 2) {
      continue;
    }

    const recordSetKey = uniqueRecords.map((record) => record.id).sort().join("|");
    if (seenRecordSets.has(recordSetKey)) {
      continue;
    }

    seenRecordSets.add(recordSetKey);
    const sortedRecords = [...uniqueRecords].sort(compareCandidates);
    groups.push({
      id: groupId(kind, key, sortedRecords),
      key,
      kind,
      records: sortedRecords,
    });
  }

  groups.sort((left, right) => right.records.length - left.records.length || left.key.localeCompare(right.key));
  return groups;
}

export function duplicateProjectFromRecord(
  record: GenerationRecord,
  context: DuplicateProjectContext = {},
): DuplicateProjectCandidate {
  return {
    id: record.id,
    title: normalizeText(record.title),
    createdAt: record.createdAt,
    folderId: context.folderId ?? "",
    folderPath: context.folderPath ?? "",
    collectionTitle: context.collectionTitle ?? "",
    requestId: normalizeText(record.requestId),
    endpoint: normalizeText(record.endpoint),
    runnerId: normalizeText(record.runnerId),
    platform: normalizeText(record.platform),
    model: normalizeText(record.model),
    prompt: normalizeText(record.prompt),
    duration: normalizeText(record.duration),
    generationElapsed: normalizeText(record.generationElapsed),
    sourceAccount: normalizeText(record.sourceAccount),
    statusCode: normalizeText(record.statusCode),
    costLabel: normalizeText(record.costLabel),
    costUsd: record.costUsd,
    jsonPayload: normalizeText(record.jsonPayload),
    importSource: normalizeText(record.importSource ?? context.importSource),
    resultAssets: record.outputs,
    promptAssets: record.inputs,
    customFields: record.extraFields,
    formFields: record.formFields ?? [],
    fieldLabels: record.fieldLabels ?? {},
  };
}

export function duplicateProjectFromPayload(
  id: string,
  payload: AddProjectSubmitPayload & { importSource?: string },
  context: DuplicateProjectContext = {},
): DuplicateProjectCandidate {
  return {
    id,
    title: normalizeText(payload.title),
    createdAt: payload.createdAt,
    folderId: context.folderId ?? "",
    folderPath: context.folderPath ?? "",
    collectionTitle: context.collectionTitle ?? "",
    requestId: normalizeText(payload.requestId),
    endpoint: normalizeText(payload.endpoint),
    runnerId: normalizeText(payload.runnerId),
    platform: normalizeText(payload.platform),
    model: normalizeText(payload.model),
    prompt: normalizeText(payload.prompt),
    duration: normalizeText(payload.duration),
    generationElapsed: normalizeText(payload.generationElapsed),
    sourceAccount: normalizeText(payload.sourceAccount),
    statusCode: normalizeText(payload.statusCode),
    costLabel: normalizeText(payload.costLabel),
    costUsd: payload.costUsd,
    jsonPayload: normalizeText(payload.jsonPayload),
    importSource: normalizeText(payload.importSource ?? context.importSource),
    resultAssets: payload.resultAssets ?? [],
    promptAssets: payload.promptAssets ?? [],
    customFields: payload.customFields ?? [],
    formFields: payload.formFields ?? [],
    fieldLabels: payload.fieldLabels ?? {},
  };
}

export function projectExactDuplicateKeys(project: DuplicateProjectCandidate) {
  return identityKeys(project);
}

export function findExactDuplicateMatches(
  project: DuplicateProjectCandidate,
  candidates: DuplicateProjectCandidate[],
) {
  const projectKeys = new Set(identityKeys(project));
  return candidates.filter((candidate) => candidate.id !== project.id && identityKeys(candidate).some((key) => projectKeys.has(key)));
}

export function buildProjectDuplicateIndex(projects: DuplicateProjectCandidate[]): ProjectDuplicateIndex {
  const exactGroups = buildGroups(projects, identityKeys, "exact");
  const exactRecordSets = exactGroups.map((group) => new Set(group.records.map((record) => record.id)));
  const resultGroups = buildGroups(projects, resultAssetKeys, "result")
    .filter((group) => {
      const groupIds = group.records.map((record) => record.id);
      return !exactRecordSets.some((exactSet) => groupIds.every((id) => exactSet.has(id)));
    });

  return {
    exactGroups,
    resultGroups,
  };
}
