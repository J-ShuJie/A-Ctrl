import { describe, expect, it } from "vitest";
import {
  TIMING_NODE_FIELD_TYPE,
  TIMING_PRIMARY_NODE_FIELD_TYPE,
  timingStagesFromJsonPayload,
  timingStagesFromNodeFields,
} from "./recordTiming";

describe("recordTiming", () => {
  it("builds timing stages from custom time node fields", () => {
    const stages = timingStagesFromNodeFields([
      {
        id: "submit",
        fieldType: TIMING_NODE_FIELD_TYPE,
        order: 10,
        label: "提交",
        value: "2026-04-30T00:37:25.000Z",
      },
      {
        id: "finish",
        fieldType: TIMING_PRIMARY_NODE_FIELD_TYPE,
        order: 20,
        label: "完成",
        value: "2026-04-30T00:41:17.000Z",
      },
    ]);

    expect(stages).toEqual([
      {
        key: "submit",
        label: "提交",
        timestamp: "2026-04-30T00:37:25.000Z",
        offsetLabel: "0.000s",
        durationLabel: "232.000s",
        primary: false,
      },
      {
        key: "finish",
        label: "完成",
        timestamp: "2026-04-30T00:41:17.000Z",
        offsetLabel: "232.000s",
        durationLabel: "",
        primary: true,
      },
    ]);
  });

  it("keeps legacy request JSON timing compatible", () => {
    const stages = timingStagesFromJsonPayload(
      JSON.stringify({
        submitted_at: "2026-04-30T00:37:25.000Z",
        ended_at: "2026-04-30T00:41:17.000Z",
      }),
    );

    expect(stages.map((stage) => [stage.key, stage.offsetLabel, stage.durationLabel, stage.primary])).toEqual([
      ["submitted", "0.000s", "232.000s", undefined],
      ["execution-finished", "232.000s", "", true],
    ]);
  });
});
