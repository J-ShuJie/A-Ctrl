<script setup lang="ts">
import { computed } from "vue";
import {
  ENTITY_ICON_COMPONENTS,
  normalizeEntityIconName,
  type EntityIconKind,
} from "../lib/entityIcons";

const props = withDefaults(
  defineProps<{
    name?: string | null;
    kind?: EntityIconKind;
    color?: string;
    decorative?: boolean;
  }>(),
  {
    kind: "project",
    decorative: true,
  },
);

const iconName = computed(() => normalizeEntityIconName(props.name, props.kind));
const iconComponent = computed(() => ENTITY_ICON_COMPONENTS[iconName.value]);
const iconStyle = computed(() => (props.color ? { color: props.color } : undefined));
</script>

<template>
  <component
    :is="iconComponent"
    :stroke-width="1.8"
    :style="iconStyle"
    :aria-hidden="decorative ? 'true' : undefined"
  />
</template>
