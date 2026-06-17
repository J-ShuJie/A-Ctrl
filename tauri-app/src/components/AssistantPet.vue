<script setup lang="ts">
import { Alignment, Fit, Layout, Rive, StateMachineInputType, type StateMachineInput } from "@rive-app/canvas";
import { useEventListener } from "@vueuse/core";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import {
  loadAssistantPetStateFromStorage,
  saveAssistantPetStateToStorage,
} from "../lib/appLocalStorage";
import type { AssistantContextKind } from "../lib/assistantManual";
import AssistantPanel from "./AssistantPanel.vue";

const props = defineProps<{
  contextKind: AssistantContextKind;
  contextLabel: string;
  selectedRecordTitle?: string;
  quiet: boolean;
}>();

const emit = defineEmits<{
  openManual: [sectionId?: string];
  openImport: [];
  openCreate: [];
}>();

const { t } = useAppI18n();

const RIVE_SRC = "/rive/ailu-pet.riv";
const ARTBOARD = "AiluPet";
const STATE_MACHINE = "assistant";
const PET_SIZE = 128;
const VIEWPORT_PADDING = 16;
const PANEL_WIDTH = 340;
const PANEL_GAP = 12;

const canvasRef = ref<HTMLCanvasElement | null>(null);
const hasRive = ref(false);
const riveUnavailable = ref(false);
const isHover = ref(false);
const isDragging = ref(false);
const panelOpen = ref(false);
const position = ref({ x: 0, y: 0 });
const viewportSize = ref({ width: 1024, height: 768 });

let riveInstance: Rive | null = null;
let dragStart: {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  moved: boolean;
} | null = null;
const riveInputs = new Map<string, StateMachineInput>();

const petStyle = computed(() => ({
  width: `${PET_SIZE}px`,
  height: `${PET_SIZE}px`,
  transform: `translate3d(${position.value.x}px, ${position.value.y}px, 0)`,
}));

const panelStyle = computed(() => {
  const viewport = viewportSize.value;
  const openToRight = position.value.x + PET_SIZE + PANEL_WIDTH + PANEL_GAP <= viewport.width - VIEWPORT_PADDING;
  const left = openToRight
    ? position.value.x + PET_SIZE + PANEL_GAP
    : position.value.x - PANEL_WIDTH - PANEL_GAP;

  return {
    left: `${clamp(left, VIEWPORT_PADDING, Math.max(VIEWPORT_PADDING, viewport.width - PANEL_WIDTH - VIEWPORT_PADDING))}px`,
    top: `${clamp(position.value.y - 48, VIEWPORT_PADDING, Math.max(VIEWPORT_PADDING, viewport.height - 220))}px`,
  };
});

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function readViewportSize() {
  if (typeof window === "undefined") {
    return { width: 1024, height: 768 };
  }

  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function clampPetPosition(nextPosition = position.value) {
  const viewport = readViewportSize();
  viewportSize.value = viewport;
  position.value = {
    x: clamp(nextPosition.x, VIEWPORT_PADDING, Math.max(VIEWPORT_PADDING, viewport.width - PET_SIZE - VIEWPORT_PADDING)),
    y: clamp(nextPosition.y, VIEWPORT_PADDING, Math.max(VIEWPORT_PADDING, viewport.height - PET_SIZE - VIEWPORT_PADDING)),
  };
}

function defaultPetPosition() {
  const viewport = readViewportSize();
  return {
    x: viewport.width - PET_SIZE - 24,
    y: viewport.height - PET_SIZE - 24,
  };
}

function restorePetPosition() {
  const stored = loadAssistantPetStateFromStorage();
  clampPetPosition({
    x: stored?.x ?? defaultPetPosition().x,
    y: stored?.y ?? defaultPetPosition().y,
  });
}

function savePetPosition() {
  saveAssistantPetStateToStorage({
    x: position.value.x,
    y: position.value.y,
  });
}

async function riveAssetExists() {
  try {
    const response = await fetch(RIVE_SRC, { method: "HEAD", cache: "no-store" });
    return response.ok;
  } catch {
    return false;
  }
}

async function initRive() {
  await nextTick();
  const canvas = canvasRef.value;
  if (!canvas || !(await riveAssetExists())) {
    riveUnavailable.value = true;
    return;
  }

  try {
    riveInstance = new Rive({
      src: RIVE_SRC,
      canvas,
      artboard: ARTBOARD,
      stateMachines: STATE_MACHINE,
      autoplay: true,
      automaticallyHandleEvents: false,
      enableRiveAssetCDN: false,
      shouldDisableRiveListeners: true,
      layout: new Layout({
        fit: Fit.Contain,
        alignment: Alignment.Center,
      }),
      onLoad: () => {
        hasRive.value = true;
        riveUnavailable.value = false;
        riveInputs.clear();
        riveInstance?.stateMachineInputs(STATE_MACHINE).forEach((input) => riveInputs.set(input.name, input));
        riveInstance?.resizeDrawingSurfaceToCanvas();
        syncRiveInputs();
      },
      onLoadError: () => {
        hasRive.value = false;
        riveUnavailable.value = true;
      },
    });
  } catch {
    hasRive.value = false;
    riveUnavailable.value = true;
  }
}

function setBooleanInput(name: string, value: boolean) {
  const input = riveInputs.get(name);
  if (input?.type === StateMachineInputType.Boolean) {
    input.value = value;
  }
}

function fireTriggerInput(name: string) {
  const input = riveInputs.get(name);
  if (input?.type === StateMachineInputType.Trigger) {
    input.fire();
  }
}

function syncRiveInputs() {
  setBooleanInput("isHover", isHover.value);
  setBooleanInput("isDragging", isDragging.value);
  setBooleanInput("isPanelOpen", panelOpen.value);
  setBooleanInput("isQuiet", props.quiet);
}

function startPetPointer(event: PointerEvent) {
  if (props.quiet) {
    return;
  }

  const target = event.currentTarget;
  if (target instanceof HTMLElement) {
    target.setPointerCapture(event.pointerId);
  }

  dragStart = {
    pointerId: event.pointerId,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startX: position.value.x,
    startY: position.value.y,
    moved: false,
  };
}

function handleWindowPointerMove(event: PointerEvent) {
  if (!dragStart || event.pointerId !== dragStart.pointerId) {
    return;
  }

  const deltaX = event.clientX - dragStart.startClientX;
  const deltaY = event.clientY - dragStart.startClientY;
  if (Math.hypot(deltaX, deltaY) > 4) {
    dragStart.moved = true;
    isDragging.value = true;
    panelOpen.value = false;
  }

  if (dragStart.moved) {
    clampPetPosition({
      x: dragStart.startX + deltaX,
      y: dragStart.startY + deltaY,
    });
  }
}

function handleWindowPointerUp(event: PointerEvent) {
  if (!dragStart || event.pointerId !== dragStart.pointerId) {
    return;
  }

  const wasMoved = dragStart.moved;
  dragStart = null;
  if (wasMoved) {
    isDragging.value = false;
    savePetPosition();
    return;
  }

  fireTriggerInput("tap");
  panelOpen.value = !panelOpen.value;
}

function openManual(sectionId?: string) {
  panelOpen.value = false;
  emit("openManual", sectionId);
}

function openImport() {
  panelOpen.value = false;
  emit("openImport");
}

function openCreate() {
  panelOpen.value = false;
  emit("openCreate");
}

useEventListener(window, "pointermove", handleWindowPointerMove);
useEventListener(window, "pointerup", handleWindowPointerUp);
useEventListener(window, "resize", () => clampPetPosition());

watch([isHover, isDragging, panelOpen, () => props.quiet], syncRiveInputs);

watch(
  () => props.quiet,
  (quiet) => {
    if (quiet) {
      panelOpen.value = false;
    }
  },
);

onMounted(() => {
  restorePetPosition();
  void initRive();
});

onBeforeUnmount(() => {
  riveInstance?.cleanup();
  riveInstance = null;
  riveInputs.clear();
});
</script>

<template>
  <div class="assistant-pet-layer" :class="{ 'assistant-pet-layer-quiet': quiet }">
    <div v-if="panelOpen && !quiet" class="assistant-panel-anchor" :style="panelStyle">
      <AssistantPanel
        :context-kind="contextKind"
        :context-label="contextLabel"
        :selected-record-title="selectedRecordTitle"
        @close="panelOpen = false"
        @open-manual="openManual"
        @open-import="openImport"
        @open-create="openCreate"
      />
    </div>

    <button
      class="assistant-pet-button"
      type="button"
      :aria-label="t('小助手')"
      :style="petStyle"
      @pointerenter="isHover = true"
      @pointerleave="isHover = false"
      @pointerdown.prevent="startPetPointer"
    >
      <canvas
        ref="canvasRef"
        class="assistant-rive-canvas"
        :class="{ 'assistant-rive-canvas-visible': hasRive && !riveUnavailable }"
        width="256"
        height="256"
      ></canvas>
      <span v-if="!hasRive || riveUnavailable" class="assistant-fallback" aria-hidden="true">
        <span class="assistant-fallback-head">
          <span class="assistant-fallback-clip"></span>
          <span class="assistant-fallback-face">
            <span class="assistant-fallback-eye assistant-fallback-eye-left"></span>
            <span class="assistant-fallback-eye assistant-fallback-eye-right"></span>
            <span class="assistant-fallback-mouth"></span>
          </span>
        </span>
        <span class="assistant-fallback-body">
          <span class="assistant-fallback-cape"></span>
          <span class="assistant-fallback-skirt"></span>
        </span>
      </span>
    </button>
  </div>
</template>

<style scoped>
.assistant-pet-layer {
  position: fixed;
  inset: 0;
  z-index: 70;
  pointer-events: none;
}

.assistant-pet-layer-quiet {
  opacity: 0.62;
}

.assistant-panel-anchor {
  position: fixed;
  pointer-events: auto;
}

.assistant-pet-button {
  position: fixed;
  left: 0;
  top: 0;
  display: grid;
  place-items: center;
  border: 0;
  background: transparent;
  padding: 0;
  cursor: grab;
  pointer-events: auto;
  touch-action: none;
  transition: filter 140ms ease, opacity 140ms ease;
}

.assistant-pet-button:hover {
  filter: drop-shadow(0 12px 18px rgba(31, 24, 18, 0.18));
}

.assistant-pet-button:active {
  cursor: grabbing;
}

.assistant-rive-canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0;
}

.assistant-rive-canvas-visible {
  opacity: 1;
}

.assistant-fallback {
  position: relative;
  display: block;
  width: 104px;
  height: 116px;
}

.assistant-fallback-head {
  position: absolute;
  left: 12px;
  top: 0;
  width: 80px;
  height: 72px;
  border: 2px solid rgba(26, 28, 38, 0.72);
  border-radius: 44px 44px 34px 34px;
  background: #2f3849;
  box-shadow: inset 0 10px 0 rgba(255, 255, 255, 0.12);
}

.assistant-fallback-head::before,
.assistant-fallback-head::after {
  position: absolute;
  bottom: -7px;
  width: 18px;
  height: 28px;
  border-radius: 10px;
  background: #2f3849;
  content: "";
}

.assistant-fallback-head::before {
  left: 3px;
  transform: rotate(14deg);
}

.assistant-fallback-head::after {
  right: 3px;
  transform: rotate(-14deg);
}

.assistant-fallback-clip {
  position: absolute;
  right: 7px;
  top: 25px;
  z-index: 2;
  width: 18px;
  height: 18px;
  border: 2px solid #22636a;
  border-radius: 6px;
  background: #56c6c5;
  box-shadow: inset 0 0 0 4px rgba(25, 55, 62, 0.18);
}

.assistant-fallback-face {
  position: absolute;
  left: 13px;
  top: 26px;
  width: 54px;
  height: 38px;
  border-radius: 24px 24px 20px 20px;
  background: #ffe3c2;
}

.assistant-fallback-eye {
  position: absolute;
  top: 13px;
  width: 9px;
  height: 12px;
  border-radius: 50%;
  background: #7a4a18;
  box-shadow: inset 0 -3px 0 #d58a24, 2px -2px 0 rgba(255, 255, 255, 0.85);
}

.assistant-fallback-eye-left {
  left: 12px;
}

.assistant-fallback-eye-right {
  right: 12px;
}

.assistant-fallback-mouth {
  position: absolute;
  left: 23px;
  top: 28px;
  width: 8px;
  height: 4px;
  border-bottom: 1.5px solid #7e4a3a;
  border-radius: 50%;
}

.assistant-fallback-body {
  position: absolute;
  left: 18px;
  top: 64px;
  width: 68px;
  height: 52px;
}

.assistant-fallback-cape {
  position: absolute;
  left: 0;
  top: 0;
  width: 68px;
  height: 38px;
  border: 2px solid rgba(92, 79, 60, 0.44);
  border-radius: 22px 22px 8px 8px;
  background: #f2e9d8;
}

.assistant-fallback-cape::before {
  position: absolute;
  left: 27px;
  top: 9px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #54c2c2;
  box-shadow: 0 9px 0 -4px #2d3848;
  content: "";
}

.assistant-fallback-skirt {
  position: absolute;
  left: 9px;
  top: 32px;
  width: 50px;
  height: 20px;
  clip-path: polygon(8% 0, 92% 0, 100% 100%, 0 100%);
  background: repeating-linear-gradient(
    90deg,
    #73868a 0,
    #73868a 9px,
    #5f7378 9px,
    #5f7378 11px
  );
}
</style>
