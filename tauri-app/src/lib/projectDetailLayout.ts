export type DetailLayoutKind = "inputs" | "timing" | "field";

export type DetailLayoutItemDraft = {
  id: string;
  kind: DetailLayoutKind;
  targetId?: string;
  order: number;
};

export type DetailLayoutFieldCandidate = {
  id: string;
  order?: number;
};

export function fieldLayoutItemId(fieldId: string) {
  return `field:${fieldId}`;
}

export function detailLayoutKey(item: DetailLayoutItemDraft) {
  if (item.kind === "field") {
    return fieldLayoutItemId(item.targetId || item.id.replace(/^field:/, ""));
  }

  return item.kind;
}

export function buildDetailLayoutCandidates(options: {
  hasInputs: boolean;
  hasTiming: boolean;
  fields: DetailLayoutFieldCandidate[];
}) {
  const items: DetailLayoutItemDraft[] = [];

  if (options.hasInputs) {
    items.push({
      id: "inputs",
      kind: "inputs",
      order: 10,
    });
  }

  if (options.hasTiming) {
    items.push({
      id: "timing",
      kind: "timing",
      order: 20,
    });
  }

  options.fields.forEach((field, index) => {
    items.push({
      id: fieldLayoutItemId(field.id),
      kind: "field",
      targetId: field.id,
      order: field.order ?? (index + 3) * 10,
    });
  });

  return items;
}

export function normalizeDetailLayoutItems(
  source: DetailLayoutItemDraft[],
  candidates: DetailLayoutItemDraft[],
) {
  const candidatesByKey = new Map(candidates.map((item) => [detailLayoutKey(item), item]));
  const usedKeys = new Set<string>();
  const orderedItems: DetailLayoutItemDraft[] = [];

  [...source]
    .sort((left, right) => left.order - right.order)
    .forEach((item) => {
      const key = detailLayoutKey(item);
      const candidate = candidatesByKey.get(key);
      if (!candidate || usedKeys.has(key)) {
        return;
      }

      usedKeys.add(key);
      orderedItems.push({ ...candidate, order: item.order });
    });

  for (const candidate of candidates) {
    const key = detailLayoutKey(candidate);
    if (!usedKeys.has(key)) {
      usedKeys.add(key);
      orderedItems.push(candidate);
    }
  }

  return orderedItems.map((item, index) => ({
    ...item,
    order: index + 1,
  }));
}
