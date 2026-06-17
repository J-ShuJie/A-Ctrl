export type ElementAssetLike = {
  id: string;
  name: string;
};

export type GroupedElementAssetItem<T extends ElementAssetLike> =
  | {
      type: "asset";
      id: string;
      asset: T;
    }
  | {
      type: "element-group";
      id: string;
      groupName: string;
      assets: T[];
    };

function elementAssetNameParts(name: string) {
  const match = /^(Element\d+)\.(.+)$/i.exec(name.trim());
  if (!match?.[1] || !match[2]?.trim()) {
    return null;
  }

  return {
    groupName: match[1],
    slotName: match[2].trim(),
  };
}

export function elementAssetSlotLabel(name: string) {
  return elementAssetNameParts(name)?.slotName ?? name;
}

export function groupElementAssets<T extends ElementAssetLike>(assets: T[]) {
  const items: GroupedElementAssetItem<T>[] = [];
  const groups = new Map<string, Extract<GroupedElementAssetItem<T>, { type: "element-group" }>>();

  for (const asset of assets) {
    const parts = elementAssetNameParts(asset.name);
    if (!parts) {
      items.push({
        type: "asset",
        id: asset.id,
        asset,
      });
      continue;
    }

    let group = groups.get(parts.groupName);
    if (!group) {
      group = {
        type: "element-group",
        id: `element-group-${parts.groupName}`,
        groupName: parts.groupName,
        assets: [],
      };
      groups.set(parts.groupName, group);
      items.push(group);
    }

    group.assets.push(asset);
  }

  return items;
}
