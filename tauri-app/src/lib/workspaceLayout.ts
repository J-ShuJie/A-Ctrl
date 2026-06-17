export type PaneWidthState = {
  navPaneWidth: number;
  secondPaneWidth: number;
};

export function clampNumber(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function minimumViewportWidthForNavPane(navPaneMinWidth: number, mainContentMinWidth: number) {
  return navPaneMinWidth + mainContentMinWidth;
}

export function minimumViewportWidthForSecondPane(options: {
  isNavCollapsed: boolean;
  navPaneMinWidth: number;
  secondPaneMinWidth: number;
  mainContentMinWidth: number;
}) {
  return (
    (options.isNavCollapsed ? 0 : options.navPaneMinWidth) +
    options.secondPaneMinWidth +
    options.mainContentMinWidth
  );
}

export function clampComparePaneRequestedWidth(width: number, minWidth: number) {
  return Math.max(minWidth, Math.round(width));
}

export function clampComparePaneWidthState(
  widths: PaneWidthState,
  options: {
    navPaneMinWidth: number;
    secondPaneMinWidth: number;
  },
): PaneWidthState {
  return {
    navPaneWidth: clampComparePaneRequestedWidth(widths.navPaneWidth, options.navPaneMinWidth),
    secondPaneWidth: clampComparePaneRequestedWidth(widths.secondPaneWidth, options.secondPaneMinWidth),
  };
}

export function contextMenuMaxHeight(viewportHeight: number, padding: number) {
  return Math.max(120, viewportHeight - padding * 2);
}

export function clampContextMenuPlacement(options: {
  x: number;
  y: number;
  viewportWidth: number;
  viewportHeight: number;
  menuWidth: number;
  menuHeight: number;
  padding: number;
}) {
  const maxHeight = contextMenuMaxHeight(options.viewportHeight, options.padding);
  const menuHeight = Math.min(options.menuHeight || maxHeight, maxHeight);
  const maxLeft = Math.max(options.padding, options.viewportWidth - options.menuWidth - options.padding);
  const maxTop = Math.max(options.padding, options.viewportHeight - menuHeight - options.padding);

  return {
    x: clampNumber(options.x, options.padding, maxLeft),
    y: clampNumber(options.y, options.padding, maxTop),
    maxHeight,
  };
}
