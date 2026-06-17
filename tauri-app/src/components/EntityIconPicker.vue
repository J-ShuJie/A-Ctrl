<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { Settings, Sparkles } from "lucide-vue-next";
import ColorValueDialog from "./ColorValueDialog.vue";
import EntityIcon from "./EntityIcon.vue";
import { useAppI18n } from "../lib/appLanguage";
import {
  AUTO_ENTITY_ICON_COLOR,
  FALLBACK_ENTITY_ICON_CUSTOM_COLOR,
  normalizeFavoriteEntityColors,
  normalizeEntityIconColor,
  normalizeHexColor,
  resolveEntityIconColor,
  type EntityIconColor,
} from "../lib/entityColors";
import {
  normalizeFavoriteEntityIcons,
  normalizeEntityIconName,
  type EntityIconKind,
} from "../lib/entityIcons";

const props = withDefaults(
  defineProps<{
    modelValue?: string | null;
    colorValue?: EntityIconColor;
    kind?: EntityIconKind;
    favoriteIcons?: string[];
    favoriteColors?: string[];
    colorSeed?: string;
    showColorControls?: boolean;
  }>(),
  {
    kind: "project",
    showColorControls: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
  "update:colorValue": [value: EntityIconColor];
  openIconSettings: [];
}>();

const isOpen = ref(false);
const isCustomColorDialogOpen = ref(false);
const pickerRef = ref<HTMLElement | null>(null);
const selectedIcon = computed(() => normalizeEntityIconName(props.modelValue, props.kind));
const selectedColor = computed(() => normalizeEntityIconColor(props.colorValue));
const selectedColorValue = computed(() => resolveEntityIconColor(selectedColor.value, props.kind, props.colorSeed || selectedIcon.value));
const iconOptions = computed(() => normalizeFavoriteEntityIcons(props.favoriteIcons).map((name) => ({ name })));
const favoriteColorOptions = computed(() => normalizeFavoriteEntityColors(props.favoriteColors));
const favoriteColorSet = computed(() => new Set(favoriteColorOptions.value));
const customColorSelected = computed(() => selectedColor.value.mode === "custom" && !favoriteColorSet.value.has(selectedColor.value.value ?? ""));
const { t } = useAppI18n();

function selectIcon(name: string) {
  emit("update:modelValue", name);
  isOpen.value = false;
}

function selectAutoColor() {
  emit("update:colorValue", { ...AUTO_ENTITY_ICON_COLOR });
}

function selectFavoriteColor(color: string) {
  emit("update:colorValue", { mode: "custom", value: normalizeHexColor(color) });
}

function customColorInputValue() {
  return selectedColor.value.mode === "custom" && selectedColor.value.value
    ? selectedColor.value.value
    : favoriteColorOptions.value[0] ?? FALLBACK_ENTITY_ICON_CUSTOM_COLOR;
}

function isFavoriteColorSelected(color: string) {
  return selectedColor.value.mode === "custom" && selectedColor.value.value === normalizeHexColor(color);
}

function openIconSettings() {
  isOpen.value = false;
  emit("openIconSettings");
}

function openCustomColorDialog() {
  isOpen.value = false;
  isCustomColorDialogOpen.value = true;
}

function closeCustomColorDialog() {
  isCustomColorDialogOpen.value = false;
}

function saveCustomColor(color: string) {
  emit("update:colorValue", { mode: "custom", value: normalizeHexColor(color) });
  closeCustomColorDialog();
}

function handleWindowPointerDown(event: PointerEvent) {
  const target = event.target;
  if (pickerRef.value && target instanceof Node && !pickerRef.value.contains(target)) {
    isOpen.value = false;
  }
}

onMounted(() => {
  window.addEventListener("pointerdown", handleWindowPointerDown);
});

onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", handleWindowPointerDown);
});
</script>

<template>
  <div ref="pickerRef" class="relative inline-flex">
    <button
      type="button"
      class="actrl-control-radius flex h-10 w-10 shrink-0 items-center justify-center border border-[var(--line)] bg-white/70 text-[var(--accent)] transition hover:bg-white"
      :aria-label="t('选择图标')"
      @click.stop="isOpen = !isOpen"
    >
      <EntityIcon :name="selectedIcon" :kind="kind" class="h-5 w-5" :color="selectedColorValue" />
    </button>

    <div
      v-if="isOpen"
      class="entity-icon-picker-panel actrl-surface-radius absolute left-0 top-[calc(100%+8px)] z-[120] border border-[var(--line)] bg-[var(--surface)] p-2 shadow-[0_18px_40px_rgba(31,24,18,0.18)]"
    >
      <div class="entity-icon-picker-top" :class="{ 'entity-icon-picker-top-with-colors': showColorControls }">
        <div v-if="showColorControls" class="entity-color-grid">
          <button
            type="button"
            class="entity-color-control"
            :class="{ 'entity-color-control-selected': selectedColor.mode === 'auto' }"
            :aria-label="t('自动颜色')"
            @click="selectAutoColor"
          >
            <span class="entity-color-swatch entity-color-swatch-auto" :style="{ background: selectedColorValue }">
              <Sparkles class="entity-color-swatch-icon" :stroke-width="2" aria-hidden="true" />
            </span>
          </button>
          <button
            v-for="color in favoriteColorOptions"
            :key="color"
            type="button"
            class="entity-color-control"
            :class="{ 'entity-color-control-selected': isFavoriteColorSelected(color) }"
            :aria-label="color"
            @click="selectFavoriteColor(color)"
          >
            <span class="entity-color-swatch" :style="{ background: color }"></span>
          </button>
          <button
            type="button"
            class="entity-color-control"
            :class="{ 'entity-color-control-selected': customColorSelected }"
            :aria-label="t('自定义颜色')"
            @click="openCustomColorDialog"
          >
            <span class="entity-color-swatch entity-color-swatch-rainbow"></span>
          </button>
        </div>
        <div v-if="showColorControls" class="entity-picker-vertical-divider"></div>
        <button
          type="button"
          class="entity-picker-settings-button actrl-control-radius"
          :aria-label="t('图标与颜色')"
          @click="openIconSettings"
        >
          <Settings class="h-6 w-6" :stroke-width="1.85" aria-hidden="true" />
        </button>
      </div>
      <div v-if="showColorControls" class="entity-picker-divider"></div>
      <div class="entity-icon-grid">
      <button
        v-for="option in iconOptions"
        :key="option.name"
        type="button"
        class="entity-icon-option actrl-control-radius"
        :class="
          selectedIcon === option.name
            ? 'entity-icon-option-selected'
            : ''
        "
        :aria-label="option.name"
        @click="selectIcon(option.name)"
      >
        <EntityIcon :name="option.name" :kind="kind" class="h-6 w-6" :color="selectedColorValue" />
      </button>
      </div>
    </div>

    <ColorValueDialog
      :open="isCustomColorDialogOpen"
      :title="t('自定义颜色')"
      :initial-color="customColorInputValue()"
      @close="closeCustomColorDialog"
      @save="saveCustomColor"
    />
  </div>
</template>

<style scoped>
.entity-icon-picker-panel {
  --entity-picker-cell: 2.75rem;
  --entity-picker-gap-x: 1rem;
  --entity-picker-gap-y: 0.75rem;
  width: max-content;
  max-width: calc(100vw - 2rem);
  padding: 0.875rem 1.125rem 1.125rem;
}

.entity-icon-picker-top {
  display: grid;
  grid-template-columns: var(--entity-picker-cell);
  justify-content: end;
  column-gap: var(--entity-picker-gap-x);
  align-items: center;
}

.entity-icon-picker-top-with-colors {
  grid-template-columns: repeat(8, var(--entity-picker-cell));
}

.entity-color-grid {
  display: grid;
  grid-template-columns: repeat(7, var(--entity-picker-cell));
  column-gap: var(--entity-picker-gap-x);
  row-gap: var(--entity-picker-gap-y);
}

.entity-icon-picker-top-with-colors .entity-color-grid {
  grid-column: 1 / span 7;
  grid-row: 1;
}

.entity-picker-vertical-divider {
  width: 1px;
  height: calc(100% - 1rem);
  border-radius: var(--actrl-radius-pill);
  background: var(--line);
  pointer-events: none;
}

.entity-icon-picker-top-with-colors .entity-picker-vertical-divider {
  grid-column: 8;
  grid-row: 1;
  align-self: center;
  justify-self: start;
  transform: translateX(calc(var(--entity-picker-gap-x) / -2 - 0.5px));
}

.entity-icon-picker-top-with-colors .entity-picker-settings-button {
  grid-column: 8;
  grid-row: 1;
}

.entity-color-control,
.entity-picker-settings-button,
.entity-icon-option {
  position: relative;
  display: grid;
  width: var(--entity-picker-cell);
  height: var(--entity-picker-cell);
  place-items: center;
  cursor: pointer;
  border: 1px solid transparent;
  border-radius: var(--actrl-radius-control);
  transition: transform 140ms ease, border-color 140ms ease, background 140ms ease, box-shadow 140ms ease;
}

.entity-color-control:hover,
.entity-picker-settings-button:hover,
.entity-icon-option:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--actrl-entity-auto-color) 66%, transparent);
  box-shadow: 0 8px 18px color-mix(in srgb, var(--actrl-entity-auto-color) 14%, transparent);
}

.entity-color-control {
  padding: 0.25rem;
  background: transparent;
}

.entity-color-control-selected {
  border-color: color-mix(in srgb, var(--actrl-entity-auto-color) 95%, transparent);
  background: color-mix(in srgb, var(--surface) 94%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--actrl-entity-auto-color) 18%, transparent);
}

.entity-color-swatch {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  overflow: hidden;
  border-radius: max(0px, calc(var(--actrl-radius-control) - 0.25rem));
}

.entity-color-control-selected .entity-color-swatch {
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--surface) 72%, transparent);
}

.entity-color-swatch-auto .entity-color-swatch-icon {
  position: relative;
  z-index: 2;
  width: 1.5rem;
  height: 1.5rem;
  color: var(--surface);
}

.entity-color-swatch-rainbow {
  background:
    linear-gradient(135deg,
      #ef4444 0 16%,
      #f97316 16% 32%,
      #facc15 32% 48%,
      #22c55e 48% 64%,
      #2563eb 64% 82%,
      #8b5cf6 82% 100%);
}

.entity-picker-settings-button {
  align-self: center;
  border-color: color-mix(in srgb, var(--line) 72%, transparent);
  background: color-mix(in srgb, var(--surface) 86%, transparent);
  color: var(--muted);
}

.entity-picker-settings-button:hover {
  color: var(--ink);
}

.entity-picker-divider {
  height: 1px;
  margin: 0.875rem 0 1.125rem;
  background: var(--line);
}

.entity-icon-grid {
  display: grid;
  grid-template-columns: repeat(8, var(--entity-picker-cell));
  column-gap: var(--entity-picker-gap-x);
  row-gap: var(--entity-picker-gap-y);
}

.entity-icon-option {
  border-color: color-mix(in srgb, var(--line) 72%, transparent);
  background: color-mix(in srgb, var(--surface) 82%, transparent);
  color: var(--actrl-entity-auto-color);
}

.entity-icon-option-selected {
  border-color: color-mix(in srgb, var(--actrl-entity-auto-color) 90%, transparent);
  background: var(--actrl-state-selected-bg);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--actrl-entity-auto-color) 18%, transparent), 0 8px 20px color-mix(in srgb, var(--actrl-entity-auto-color) 12%, transparent);
}
</style>
