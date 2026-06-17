import { invoke } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AssetAttachment, GenerationRecord, WorkspaceSnapshot } from "../types/library";
import { normalizeFavoriteEntityColors } from "./entityColors";
import { normalizeFavoriteEntityIcons } from "./entityIcons";
import { loadPersistedWorkspace } from "./workspacePersistence";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

const mockInvoke = vi.mocked(invoke);
const defaultFavoriteIcons = normalizeFavoriteEntityIcons(undefined);
const defaultFavoriteColors = normalizeFavoriteEntityColors(undefined);

function asset(overrides: Partial<AssetAttachment> = {}): AssetAttachment {
  return {
    id: overrides.id ?? "asset-1",
    name: overrides.name ?? "asset.png",
    kind: overrides.kind ?? "image",
    role: overrides.role ?? "input",
    source: overrides.source ?? "",
    status: overrides.status ?? "imported",
    ...overrides,
  };
}

function record(overrides: Partial<GenerationRecord> = {}): GenerationRecord {
  return {
    id: overrides.id ?? "record-1",
    sessionId: overrides.sessionId ?? "session-1",
    title: overrides.title ?? "Project",
    createdAt: overrides.createdAt ?? "2026-05-01T10:00:00.000Z",
    lastViewedAt: overrides.lastViewedAt ?? "2026-05-01T10:00:00.000Z",
    model: overrides.model ?? "model",
    platform: overrides.platform ?? "",
    requestId: overrides.requestId ?? "",
    prompt: overrides.prompt ?? "",
    seed: overrides.seed ?? "",
    duration: overrides.duration ?? "",
    costUsd: overrides.costUsd ?? 0,
    costLabel: overrides.costLabel ?? "",
    tags: overrides.tags ?? [],
    status: overrides.status ?? "draft",
    poster: overrides.poster ?? {
      background: "",
      glow: "",
      label: "",
    },
    inputs: overrides.inputs ?? [],
    outputs: overrides.outputs ?? [],
    formFields: overrides.formFields,
    extraFields: overrides.extraFields ?? [],
    notes: overrides.notes ?? "",
  };
}

function snapshot(overrides: Partial<WorkspaceSnapshot> = {}): WorkspaceSnapshot {
  return {
    generatedAt: overrides.generatedAt ?? "2026-05-01T10:00:00.000Z",
    stats: overrides.stats ?? {
      localStorageLabel: "0 GB",
      expiringSoon: 0,
      unsyncedCount: 0,
      pendingMetadata: 0,
    },
    folders: overrides.folders ?? [],
    projects: overrides.projects ?? [],
    sessions: overrides.sessions ?? [],
    records: overrides.records ?? [],
    presets: overrides.presets ?? [],
  };
}

describe("workspace persistence validation", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
  });

  it("accepts a valid workspace snapshot", async () => {
    const validSnapshot = snapshot({
      records: [
        record({
          inputs: [asset()],
          extraFields: [{ id: "field-1", label: "Prompt", value: "", assets: [asset({ id: "field-asset" })] }],
        }),
      ],
    });
    mockInvoke.mockResolvedValue({ snapshot: validSnapshot, viewSettings: null, workspacePath: "  test.actrl  " });

    const result = await loadPersistedWorkspace();

    expect(result.backendAvailable).toBe(true);
    expect(result.snapshot?.records[0]?.inputs[0]?.id).toBe("asset-1");
    expect(result.workspacePath).toBe("test.actrl");
  });

  it("rejects invalid deep record structure", async () => {
    mockInvoke.mockResolvedValue({
      snapshot: {
        ...snapshot(),
        records: [
          {
            ...record(),
            inputs: "not-an-array",
          },
        ],
      },
      viewSettings: null,
    });

    const result = await loadPersistedWorkspace();

    expect(result.backendAvailable).toBe(false);
    expect(result.snapshot).toBeNull();
  });

  it("rejects invalid deep asset structure", async () => {
    mockInvoke.mockResolvedValue({
      snapshot: {
        ...snapshot(),
        records: [
          {
            ...record(),
            outputs: [{ ...asset(), source: 123 }],
          },
        ],
      },
      viewSettings: null,
    });

    const result = await loadPersistedWorkspace();

    expect(result.backendAvailable).toBe(false);
    expect(result.snapshot).toBeNull();
  });

  it("rejects invalid deep field asset structure", async () => {
    mockInvoke.mockResolvedValue({
      snapshot: {
        ...snapshot(),
        records: [
          {
            ...record(),
            extraFields: [{ id: "field-1", label: "Prompt", value: "", assets: [{ ...asset(), source: 123 }] }],
          },
        ],
      },
      viewSettings: null,
    });

    const result = await loadPersistedWorkspace();

    expect(result.backendAvailable).toBe(false);
    expect(result.snapshot).toBeNull();
  });

  it("rejects view settings with invalid required fields", async () => {
    mockInvoke.mockResolvedValue({
      snapshot: null,
      viewSettings: {
        folderSortMode: 1,
        itemSortMode: "manual",
      },
    });

    const result = await loadPersistedWorkspace();

    expect(result.backendAvailable).toBe(true);
    expect(result.viewSettings).toBeNull();
  });

  it("normalizes invalid optional view settings", async () => {
    mockInvoke.mockResolvedValue({
      snapshot: null,
      viewSettings: {
        folderSortMode: "manual",
        itemSortMode: "manual",
        language: "invalid",
        trashAutoDeleteDays: -1,
        customExportDirectory: "   ",
        dialogQuickCloseEnabled: "yes",
        dialogQuickClosePrompted: 1,
        detailOutlineDefaultOpen: "no",
        deleteConfirmEnabled: "no",
      },
    });

    const result = await loadPersistedWorkspace();

    expect(result.viewSettings).toEqual({
      folderSortMode: "manual",
      itemSortMode: "manual",
      language: "zh-CN",
      trashAutoDeleteDays: 30,
      customExportDirectory: null,
      dialogQuickCloseEnabled: false,
      dialogQuickClosePrompted: false,
      detailOutlineDefaultOpen: true,
      deleteConfirmEnabled: true,
      appearance: {
        builtinPresetId: "default",
        activePackId: "",
        activePackPresetId: "",
        userOverrides: {},
      },
      favoriteIcons: defaultFavoriteIcons,
      favoriteColors: defaultFavoriteColors,
    });
  });

  it("keeps legacy duplicate detection delete confirmation settings", async () => {
    mockInvoke.mockResolvedValue({
      snapshot: null,
      viewSettings: {
        folderSortMode: "manual",
        itemSortMode: "manual",
        duplicateDetectionDeleteConfirmEnabled: false,
      },
    });

    const result = await loadPersistedWorkspace();

    expect(result.viewSettings?.deleteConfirmEnabled).toBe(false);
  });

  it("normalizes appearance settings", async () => {
    mockInvoke.mockResolvedValue({
      snapshot: null,
      viewSettings: {
        folderSortMode: "manual",
        itemSortMode: "manual",
        appearance: {
          builtinPresetId: " default ",
          activePackId: " pack.demo ",
          activePackPresetId: " default ",
          userOverrides: {
            density: "default",
            fontScale: 1.2,
            radiusScale: 12,
          },
        },
      },
    });

    const result = await loadPersistedWorkspace();

    expect(result.viewSettings?.appearance).toEqual({
      builtinPresetId: "default",
      activePackId: "pack.demo",
      activePackPresetId: "default",
      userOverrides: {
        density: "default",
        fontScale: 1.2,
        radiusScale: 12,
      },
    });
  });
});
