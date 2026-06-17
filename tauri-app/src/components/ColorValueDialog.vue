<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { X } from "lucide-vue-next";
import { useAppI18n } from "../lib/appLanguage";
import {
  FALLBACK_ENTITY_ICON_CUSTOM_COLOR,
  isSafeCustomEntityColor,
  normalizeFavoriteEntityColors,
  normalizeHexColor,
} from "../lib/entityColors";

type RgbChannel = "r" | "g" | "b";

const COLOR_HUE_MAX = 359.999;

const props = defineProps<{
  open: boolean;
  title: string;
  initialColor?: string;
  unavailableColors?: string[];
}>();

const emit = defineEmits<{
  close: [];
  save: [value: string];
}>();

const { t } = useAppI18n();

const colorValue = ref(FALLBACK_ENTITY_ICON_CUSTOM_COLOR);
const colorHexInput = ref(FALLBACK_ENTITY_ICON_CUSTOM_COLOR);
const colorHue = ref(30);
const colorSaturation = ref(0.68);
const colorBrightness = ref(0.82);

const normalizedUnavailableColors = computed(() =>
  props.unavailableColors ? normalizeFavoriteEntityColors(props.unavailableColors) : [],
);
const colorRgb = computed(() => hexToRgb(colorValue.value));
const colorMapStyle = computed(() => ({
  background: `linear-gradient(to top, #000 0%, transparent 100%), linear-gradient(to right, #fff 0%, hsl(${colorHue.value} 100% 50%) 100%)`,
}));
const colorMapMarkerStyle = computed(() => ({
  left: `${colorSaturation.value * 100}%`,
  top: `${(1 - colorBrightness.value) * 100}%`,
}));
const colorHueMarkerStyle = computed(() => ({
  top: `${(colorHue.value / COLOR_HUE_MAX) * 100}%`,
}));
const canSaveColor = computed(() => {
  if (!isSafeCustomEntityColor(colorHexInput.value)) {
    return false;
  }

  const color = normalizeHexColor(colorHexInput.value);
  return !normalizedUnavailableColors.value.includes(color);
});

watch(
  () => [props.open, props.initialColor] as const,
  ([open]) => {
    if (!open) {
      return;
    }

    const initialColor =
      typeof props.initialColor === "string" && isSafeCustomEntityColor(props.initialColor)
        ? props.initialColor
        : FALLBACK_ENTITY_ICON_CUSTOM_COLOR;
    setColorValue(initialColor);
  },
  { immediate: true },
);

function colorValueFromEvent(event: Event) {
  const target = event.target;
  return target instanceof HTMLInputElement ? target.value : "";
}

function numberValueFromEvent(event: Event) {
  const value = Number(colorValueFromEvent(event));
  return Number.isFinite(value) ? value : 0;
}

function clampColorByte(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function clampColorRatio(value: number) {
  return Math.max(0, Math.min(1, value));
}

function clampColorHue(value: number) {
  return Math.max(0, Math.min(COLOR_HUE_MAX, value));
}

function hexToRgb(value: string) {
  const color = normalizeHexColor(value);
  return {
    r: Number.parseInt(color.slice(1, 3), 16),
    g: Number.parseInt(color.slice(3, 5), 16),
    b: Number.parseInt(color.slice(5, 7), 16),
  };
}

function rgbToHex(rgb: { r: number; g: number; b: number }) {
  return `#${[rgb.r, rgb.g, rgb.b]
    .map((value) => clampColorByte(value).toString(16).padStart(2, "0"))
    .join("")}`;
}

function rgbToHsv(rgb: { r: number; g: number; b: number }, fallbackHue = colorHue.value) {
  const r = clampColorByte(rgb.r) / 255;
  const g = clampColorByte(rgb.g) / 255;
  const b = clampColorByte(rgb.b) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = fallbackHue;

  if (delta > 0) {
    if (max === r) {
      hue = 60 * (((g - b) / delta) % 6);
    } else if (max === g) {
      hue = 60 * ((b - r) / delta + 2);
    } else {
      hue = 60 * ((r - g) / delta + 4);
    }
  }

  return {
    h: ((hue % 360) + 360) % 360,
    s: max === 0 ? 0 : delta / max,
    v: max,
  };
}

function hsvToRgb(hue: number, saturation: number, brightness: number) {
  const h = clampColorHue(hue);
  const s = clampColorRatio(saturation);
  const v = clampColorRatio(brightness);
  const chroma = v * s;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - chroma;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = chroma;
    g = x;
  } else if (h < 120) {
    r = x;
    g = chroma;
  } else if (h < 180) {
    g = chroma;
    b = x;
  } else if (h < 240) {
    g = x;
    b = chroma;
  } else if (h < 300) {
    r = x;
    b = chroma;
  } else {
    r = chroma;
    b = x;
  }

  return {
    r: (r + m) * 255,
    g: (g + m) * 255,
    b: (b + m) * 255,
  };
}

function syncHsvFromHex(value: string) {
  const hsv = rgbToHsv(hexToRgb(value));
  colorHue.value = clampColorHue(hsv.h);
  colorSaturation.value = hsv.s;
  colorBrightness.value = hsv.v;
}

function setColorFromHsv(hue: number, saturation: number, brightness: number) {
  colorHue.value = clampColorHue(hue);
  colorSaturation.value = clampColorRatio(saturation);
  colorBrightness.value = clampColorRatio(brightness);
  const color = rgbToHex(hsvToRgb(colorHue.value, colorSaturation.value, colorBrightness.value));
  colorValue.value = color;
  colorHexInput.value = color;
}

function pointerRatioInElement(event: PointerEvent, element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  return {
    x: clampColorRatio((event.clientX - rect.left) / Math.max(rect.width, 1)),
    y: clampColorRatio((event.clientY - rect.top) / Math.max(rect.height, 1)),
  };
}

function updateColorMapFromPointer(event: PointerEvent) {
  const element = event.currentTarget;
  if (!(element instanceof HTMLElement)) {
    return;
  }

  const position = pointerRatioInElement(event, element);
  setColorFromHsv(colorHue.value, position.x, 1 - position.y);
}

function beginColorMapPointer(event: PointerEvent) {
  event.preventDefault();
  const element = event.currentTarget;
  if (element instanceof HTMLElement) {
    element.setPointerCapture(event.pointerId);
  }
  updateColorMapFromPointer(event);
}

function dragColorMapPointer(event: PointerEvent) {
  if (event.buttons === 0) {
    return;
  }
  updateColorMapFromPointer(event);
}

function updateHueFromPointer(event: PointerEvent) {
  const element = event.currentTarget;
  if (!(element instanceof HTMLElement)) {
    return;
  }

  const position = pointerRatioInElement(event, element);
  setColorFromHsv(position.y * COLOR_HUE_MAX, colorSaturation.value, colorBrightness.value);
}

function beginHuePointer(event: PointerEvent) {
  event.preventDefault();
  const element = event.currentTarget;
  if (element instanceof HTMLElement) {
    element.setPointerCapture(event.pointerId);
  }
  updateHueFromPointer(event);
}

function dragHuePointer(event: PointerEvent) {
  if (event.buttons === 0) {
    return;
  }
  updateHueFromPointer(event);
}

function setColorValue(value: string) {
  const color = normalizeHexColor(value);
  colorValue.value = color;
  colorHexInput.value = color;
  syncHsvFromHex(color);
}

function updateHexInput(value: string) {
  colorHexInput.value = value.trim();
  if (isSafeCustomEntityColor(colorHexInput.value)) {
    setColorValue(colorHexInput.value);
  }
}

function updateRgb(channel: RgbChannel, value: number) {
  const rgb = { ...colorRgb.value, [channel]: clampColorByte(value) };
  setColorValue(rgbToHex(rgb));
}

function saveColor() {
  if (!canSaveColor.value) {
    return;
  }

  emit("save", normalizeHexColor(colorHexInput.value));
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[140] flex items-center justify-center bg-[rgba(18,16,13,0.22)] px-4"
      @pointerdown.stop
      @pointerup.stop
      @pointercancel.stop
    >
      <section class="actrl-surface-radius w-full max-w-[570px] border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_60px_rgba(31,24,18,0.18)]">
        <header class="flex h-14 items-center justify-between border-b border-[var(--line)] px-5">
          <h3 class="text-base font-semibold text-[var(--ink)]">{{ title }}</h3>
          <button
            class="actrl-control-radius grid h-8 w-8 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
            type="button"
            @click="emit('close')"
          >
            <X class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
          </button>
        </header>

        <div class="p-5">
          <div class="grid gap-5 sm:grid-cols-[17.25rem_minmax(0,20rem)]">
            <div class="grid grid-cols-[15rem_1.5rem] gap-3">
              <button
                class="actrl-control-radius relative h-60 w-60 touch-none overflow-hidden border border-[var(--line)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)]"
                type="button"
                :aria-label="t('取色板')"
                :style="colorMapStyle"
                @pointerdown="beginColorMapPointer"
                @pointermove="dragColorMapPointer"
              >
                <span
                  class="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.42),0_2px_8px_rgba(0,0,0,0.28)]"
                  :style="colorMapMarkerStyle"
                ></span>
              </button>
              <button
                class="relative h-60 w-6 touch-none rounded-full border border-[var(--line)]"
                type="button"
                :aria-label="t('色相')"
                @pointerdown="beginHuePointer"
                @pointermove="dragHuePointer"
              >
                <span class="absolute inset-0 rounded-full bg-[linear-gradient(to_bottom,#ef4444,#f97316,#facc15,#22c55e,#06b6d4,#2563eb,#8b5cf6,#ef4444)]"></span>
                <span
                  class="absolute left-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.42),0_2px_8px_rgba(0,0,0,0.24)]"
                  :style="colorHueMarkerStyle"
                ></span>
              </button>
            </div>

            <div class="space-y-4">
              <div class="flex items-center gap-4">
                <div
                  class="actrl-control-radius h-16 w-16 shrink-0 border border-[var(--line)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28)]"
                  :style="{ background: colorValue }"
                ></div>
                <label class="min-w-0 flex-1 text-sm font-semibold text-[var(--ink)]">
                  <span>{{ t("颜色值") }}</span>
                  <input
                    class="mt-2 w-full border border-[var(--line)] bg-white px-3 py-2 font-mono text-sm font-normal text-[var(--ink)] outline-none transition focus:border-[rgba(28,22,14,0.32)]"
                    type="text"
                    maxlength="7"
                    spellcheck="false"
                    :value="colorHexInput"
                    @input="updateHexInput(colorValueFromEvent($event))"
                  />
                </label>
              </div>

              <div class="space-y-3">
                <label class="grid grid-cols-[1.25rem_minmax(0,1fr)_4rem] items-center gap-3 text-sm text-[var(--ink)]">
                  <span class="font-semibold">R</span>
                  <input
                    class="accent-[var(--ink)]"
                    type="range"
                    min="0"
                    max="255"
                    step="1"
                    :value="colorRgb.r"
                    @input="updateRgb('r', numberValueFromEvent($event))"
                  />
                  <input
                    class="border border-[var(--line)] bg-white px-2 py-1 text-center text-sm outline-none"
                    type="number"
                    min="0"
                    max="255"
                    step="1"
                    :value="colorRgb.r"
                    @input="updateRgb('r', numberValueFromEvent($event))"
                  />
                </label>
                <label class="grid grid-cols-[1.25rem_minmax(0,1fr)_4rem] items-center gap-3 text-sm text-[var(--ink)]">
                  <span class="font-semibold">G</span>
                  <input
                    class="accent-[var(--ink)]"
                    type="range"
                    min="0"
                    max="255"
                    step="1"
                    :value="colorRgb.g"
                    @input="updateRgb('g', numberValueFromEvent($event))"
                  />
                  <input
                    class="border border-[var(--line)] bg-white px-2 py-1 text-center text-sm outline-none"
                    type="number"
                    min="0"
                    max="255"
                    step="1"
                    :value="colorRgb.g"
                    @input="updateRgb('g', numberValueFromEvent($event))"
                  />
                </label>
                <label class="grid grid-cols-[1.25rem_minmax(0,1fr)_4rem] items-center gap-3 text-sm text-[var(--ink)]">
                  <span class="font-semibold">B</span>
                  <input
                    class="accent-[var(--ink)]"
                    type="range"
                    min="0"
                    max="255"
                    step="1"
                    :value="colorRgb.b"
                    @input="updateRgb('b', numberValueFromEvent($event))"
                  />
                  <input
                    class="border border-[var(--line)] bg-white px-2 py-1 text-center text-sm outline-none"
                    type="number"
                    min="0"
                    max="255"
                    step="1"
                    :value="colorRgb.b"
                    @input="updateRgb('b', numberValueFromEvent($event))"
                  />
                </label>
              </div>

              <div class="flex justify-end gap-2 pt-1">
                <button class="px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="emit('close')">{{ t("取消") }}</button>
                <button
                  class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white transition disabled:cursor-not-allowed disabled:opacity-40"
                  type="button"
                  :disabled="!canSaveColor"
                  @click="saveColor"
                >
                  {{ t("保存") }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>
