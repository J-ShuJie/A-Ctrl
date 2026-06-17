export type TimingStageKey =
  | "submitted"
  | "warm-start"
  | "execution-started"
  | "first-byte"
  | "execution-finished";

export const TIMING_NODE_FIELD_TYPE = "datetime-node";
export const TIMING_PRIMARY_NODE_FIELD_TYPE = "datetime-primary-node";

export type TimingStage = {
  key: TimingStageKey | string;
  label: string;
  timestamp: string;
  offsetLabel: string;
  durationLabel: string;
  primary?: boolean;
};

export type TimingNodeFieldSource = {
  id?: string;
  key?: string;
  fieldType?: string;
  order?: number;
  label: string;
  value: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function recordStringValue(source: Record<string, unknown> | null, key: string) {
  const value = source?.[key];
  return typeof value === "string" ? value.trim() : "";
}

export function parseRecordJsonPayload(payload?: string | null) {
  const trimmed = payload?.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = JSON.parse(trimmed);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function parseTimestamp(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function formatTimingSeconds(value: number | null) {
  if (value == null || !Number.isFinite(value)) {
    return "";
  }

  return `${value.toFixed(3)}s`;
}

function timingStageOffsetLabel(startTime: number | null, eventTime: number | null) {
  if (startTime == null || eventTime == null) {
    return "";
  }

  return formatTimingSeconds(Math.max(0, (eventTime - startTime) / 1000));
}

function timingStageDurationLabel(eventTime: number | null, nextEventTime: number | null) {
  if (eventTime == null || nextEventTime == null || nextEventTime < eventTime) {
    return "";
  }

  return formatTimingSeconds((nextEventTime - eventTime) / 1000);
}

function timingStagesFromRawStages(
  rawStages: Array<{ key: string; label: string; timestamp: string; primary?: boolean }>,
): TimingStage[] {
  const validStages = rawStages.filter((stage) => stage.timestamp.trim());
  if (!validStages.length) {
    return [];
  }

  const startTime = parseTimestamp(validStages[0].timestamp);

  return validStages.map((stage, index) => {
    const eventTime = parseTimestamp(stage.timestamp);
    const nextStage = validStages[index + 1];
    const nextEventTime = nextStage ? parseTimestamp(nextStage.timestamp) : null;

    return {
      key: stage.key,
      label: stage.label,
      timestamp: stage.timestamp,
      offsetLabel: timingStageOffsetLabel(startTime, eventTime),
      durationLabel: timingStageDurationLabel(eventTime, nextEventTime),
      primary: stage.primary,
    };
  });
}

export function isTimingNodeField(field: TimingNodeFieldSource) {
  return field.fieldType === TIMING_NODE_FIELD_TYPE || field.fieldType === TIMING_PRIMARY_NODE_FIELD_TYPE;
}

export function timingStagesFromNodeFields(fields: TimingNodeFieldSource[] = []): TimingStage[] {
  const orderedFields = [...fields]
    .filter(isTimingNodeField)
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0));

  return timingStagesFromRawStages(
    orderedFields.map((field, index) => ({
      key: field.id?.trim() || field.key?.trim() || `time-node-${index + 1}`,
      label: field.label.trim() || "-",
      timestamp: field.value.trim(),
      primary: field.fieldType === TIMING_PRIMARY_NODE_FIELD_TYPE,
    })),
  );
}

export function timingStagesFromPayload(payload: Record<string, unknown> | null): TimingStage[] {
  if (!payload) {
    return [];
  }

  return timingStagesFromRawStages([
    {
      key: "submitted" as const,
      label: "Submitted",
      timestamp:
        recordStringValue(payload, "submitted_at") ||
        recordStringValue(payload, "request_started_at") ||
        recordStringValue(payload, "queued_at"),
    },
    {
      key: "warm-start" as const,
      label: "Warm Start",
      timestamp: recordStringValue(payload, "started_processing_at"),
    },
    {
      key: "execution-started" as const,
      label: "Execution Started",
      timestamp: recordStringValue(payload, "started_at"),
    },
    {
      key: "first-byte" as const,
      label: "First Byte",
      timestamp: recordStringValue(payload, "first_byte_at"),
    },
    {
      key: "execution-finished" as const,
      label: "Execution Finished",
      timestamp: recordStringValue(payload, "ended_at"),
      primary: true,
    },
  ]);
}

export function timingStagesFromJsonPayload(payload?: string | null) {
  return timingStagesFromPayload(parseRecordJsonPayload(payload));
}
