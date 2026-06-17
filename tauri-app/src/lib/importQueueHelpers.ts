type ImportQueueColorItem = {
  labelNumber?: number;
  color: string;
};

type ImportQueueSourceTextItem = {
  spanStart?: number;
  spanEnd?: number;
  source: string;
};

type SourceTextRange = {
  start: number;
  end: number;
};

const IMPORT_ITEM_COLORS = [
  "#4e79a7",
  "#f28e2b",
  "#59a14f",
  "#e15759",
  "#76b7b2",
  "#b07aa1",
  "#9c755f",
  "#edc948",
  "#ff9da7",
  "#79706e",
  "#2f4b7c",
  "#a05195",
  "#d45087",
  "#665191",
  "#00876c",
  "#b86b1f",
  "#5f9ed1",
  "#c44e52",
  "#8172b3",
  "#64b5a7",
  "#8c6d31",
  "#b279a2",
  "#499894",
  "#d37295",
];

const LOCAL_COLOR_WINDOW = 10;
const MIN_LOCAL_COLOR_DISTANCE = 105;

type RgbColor = {
  r: number;
  g: number;
  b: number;
};

function hslToHex(hue: number, saturation: number, lightness: number) {
  const normalizedHue = (((hue % 360) + 360) % 360) / 360;
  const normalizedSaturation = Math.max(0, Math.min(100, saturation)) / 100;
  const normalizedLightness = Math.max(0, Math.min(100, lightness)) / 100;
  const hueToRgb = (start: number, end: number, shift: number) => {
    let value = shift;
    if (value < 0) {
      value += 1;
    }
    if (value > 1) {
      value -= 1;
    }
    if (value < 1 / 6) {
      return start + (end - start) * 6 * value;
    }
    if (value < 1 / 2) {
      return end;
    }
    if (value < 2 / 3) {
      return start + (end - start) * (2 / 3 - value) * 6;
    }
    return start;
  };
  const end =
    normalizedLightness < 0.5
      ? normalizedLightness * (1 + normalizedSaturation)
      : normalizedLightness + normalizedSaturation - normalizedLightness * normalizedSaturation;
  const start = 2 * normalizedLightness - end;
  const channels =
    normalizedSaturation === 0
      ? [normalizedLightness, normalizedLightness, normalizedLightness]
      : [
          hueToRgb(start, end, normalizedHue + 1 / 3),
          hueToRgb(start, end, normalizedHue),
          hueToRgb(start, end, normalizedHue - 1 / 3),
        ];
  return `#${channels
    .map((channel) =>
      Math.round(channel * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function importItemColor(index: number) {
  if (index < IMPORT_ITEM_COLORS.length) {
    return IMPORT_ITEM_COLORS[index] ?? IMPORT_ITEM_COLORS[0];
  }

  const generatedIndex = index - IMPORT_ITEM_COLORS.length;
  const hue = Math.round((generatedIndex * 137.508 + 24) % 360);
  const saturation = 46 + (generatedIndex % 3) * 7;
  const lightness = 38 + (Math.floor(generatedIndex / 3) % 3) * 7;
  return hslToHex(hue, saturation, lightness);
}

function hexToRgb(color: string): RgbColor | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) {
    return null;
  }

  const value = Number.parseInt(match[1], 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
}

function colorDistance(left: string, right: string) {
  const leftRgb = hexToRgb(left);
  const rightRgb = hexToRgb(right);
  if (!leftRgb || !rightRgb) {
    return Number.POSITIVE_INFINITY;
  }

  const redMean = (leftRgb.r + rightRgb.r) / 2;
  const redWeight = 2 + redMean / 256;
  const greenWeight = 4;
  const blueWeight = 2 + (255 - redMean) / 256;
  return Math.sqrt(
    redWeight * (leftRgb.r - rightRgb.r) ** 2 +
      greenWeight * (leftRgb.g - rightRgb.g) ** 2 +
      blueWeight * (leftRgb.b - rightRgb.b) ** 2,
  );
}

function minColorDistance(color: string, comparisonColors: string[]) {
  if (!comparisonColors.length) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.min(...comparisonColors.map((comparisonColor) => colorDistance(color, comparisonColor)));
}

export function nearbyImportItemColors(labelNumber: number, items: ImportQueueColorItem[]) {
  return items
    .filter(
      (item) =>
        typeof item.labelNumber === "number" &&
        Math.abs(item.labelNumber - labelNumber) <= LOCAL_COLOR_WINDOW,
    )
    .map((item) => item.color);
}

export function nextAvailableImportItemColor(usedColors: Set<string>, nearbyColors: string[] = []) {
  let fallbackColor = "";
  let fallbackDistance = -1;
  let index = 0;
  while (index < 1024) {
    const color = importItemColor(index);
    if (usedColors.has(color)) {
      index += 1;
      continue;
    }

    const distance = minColorDistance(color, nearbyColors);
    if (distance >= MIN_LOCAL_COLOR_DISTANCE) {
      usedColors.add(color);
      return color;
    }

    if (distance > fallbackDistance) {
      fallbackColor = color;
      fallbackDistance = distance;
    }
    index += 1;
  }

  const color = fallbackColor || importItemColor(usedColors.size + IMPORT_ITEM_COLORS.length);
  usedColors.add(color);
  return color;
}

export function sourceTextRangeForImportItem(sourceText: string, item: ImportQueueSourceTextItem) {
  if (typeof item.spanStart === "number" && typeof item.spanEnd === "number") {
    const sourceSlice = sourceText.slice(item.spanStart, item.spanEnd);
    if (sourceSlice.trim() === item.source.trim()) {
      return {
        start: item.spanStart,
        end: item.spanEnd,
      };
    }
  }

  const sourceIndex = sourceText.indexOf(item.source);
  if (sourceIndex >= 0) {
    return {
      start: sourceIndex,
      end: sourceIndex + item.source.length,
    };
  }

  return null;
}

export function sourceTextWithoutImportItems(sourceText: string, items: ImportQueueSourceTextItem[]) {
  const ranges = items
    .map((item) => sourceTextRangeForImportItem(sourceText, item))
    .filter((range): range is SourceTextRange => !!range)
    .sort((left, right) => right.start - left.start);

  return ranges.reduce(
    (text, range) => `${text.slice(0, range.start)}${text.slice(range.end)}`,
    sourceText,
  );
}
