import { describe, expect, it } from "vitest";
import {
  clampComparePaneRequestedWidth,
  clampComparePaneWidthState,
  clampContextMenuPlacement,
  clampNumber,
  contextMenuMaxHeight,
  minimumViewportWidthForNavPane,
  minimumViewportWidthForSecondPane,
} from "./workspaceLayout";

describe("workspace layout", () => {
  it("clamps numeric values", () => {
    expect(clampNumber(4, 8, 20)).toBe(8);
    expect(clampNumber(24, 8, 20)).toBe(20);
    expect(clampNumber(12, 8, 20)).toBe(12);
  });

  it("computes minimum viewport widths from pane state", () => {
    expect(minimumViewportWidthForNavPane(220, 320)).toBe(540);
    expect(
      minimumViewportWidthForSecondPane({
        isNavCollapsed: false,
        navPaneMinWidth: 220,
        secondPaneMinWidth: 260,
        mainContentMinWidth: 320,
      }),
    ).toBe(800);
    expect(
      minimumViewportWidthForSecondPane({
        isNavCollapsed: true,
        navPaneMinWidth: 220,
        secondPaneMinWidth: 260,
        mainContentMinWidth: 320,
      }),
    ).toBe(580);
  });

  it("clamps compare pane widths to requested minimums", () => {
    expect(clampComparePaneRequestedWidth(99.4, 120)).toBe(120);
    expect(clampComparePaneRequestedWidth(121.6, 120)).toBe(122);
    expect(
      clampComparePaneWidthState(
        {
          navPaneWidth: 90,
          secondPaneWidth: 244.4,
        },
        {
          navPaneMinWidth: 120,
          secondPaneMinWidth: 160,
        },
      ),
    ).toEqual({
      navPaneWidth: 120,
      secondPaneWidth: 244,
    });
  });

  it("keeps context menus inside the viewport", () => {
    expect(contextMenuMaxHeight(400, 8)).toBe(384);
    expect(
      clampContextMenuPlacement({
        x: 390,
        y: 390,
        viewportWidth: 400,
        viewportHeight: 400,
        menuWidth: 160,
        menuHeight: 180,
        padding: 8,
      }),
    ).toEqual({
      x: 232,
      y: 212,
      maxHeight: 384,
    });
  });
});
