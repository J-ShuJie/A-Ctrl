<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import {
  clearBackdropPointerStart,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  requestEscapeQuickClose,
  useDialogQuickCloseRequester,
} from "../lib/dialogQuickClose";
import { cloneRecordFilters, createEmptyRecordFilters } from "../lib/recordFilters";
import type { FilterFieldOption, RecordFilters } from "../types/filtering";

const props = defineProps<{
  open: boolean;
  filters: RecordFilters;
  fieldOptions: FilterFieldOption[];
  settingFieldOptions: FilterFieldOption[];
  hiddenFieldKeys: string[];
}>();

const emit = defineEmits<{
  close: [];
  "update:filters": [value: RecordFilters];
  "update:hiddenFieldKeys": [value: string[]];
}>();

const requestQuickClose = useDialogQuickCloseRequester();
const { t, label: knownLabel, locale } = useAppI18n();

const draft = ref<RecordFilters>(cloneRecordFilters(props.filters));
const isSyncingDraft = ref(false);
const settingsDialogOpen = ref(false);

function rootFieldKey(fieldKey: string) {
  return fieldKey.split("/")[0]?.trim() || fieldKey.trim();
}

function rootFieldLabel(label: string) {
  return label.split(/[：:]/)[0]?.trim() || label.trim();
}

const hiddenFieldKeySet = computed(() => new Set(props.hiddenFieldKeys.map((fieldKey) => rootFieldKey(fieldKey))));
const visibleFieldOptions = computed(() => {
  return props.fieldOptions.filter((field) => field.values.length > 0 && !hiddenFieldKeySet.value.has(rootFieldKey(field.key)));
});
const settingFieldOptions = computed(() => {
  const fieldMap = new Map<string, string>();
  for (const field of props.settingFieldOptions) {
    const key = rootFieldKey(field.key);
    if (!fieldMap.has(key)) {
      fieldMap.set(key, rootFieldLabel(field.label));
    }
  }

  return [...fieldMap.entries()]
    .map(([key, label]) => ({ key, label }))
    .sort((left, right) => {
      if (left.key === "model") {
        return -1;
      }
      if (right.key === "model") {
        return 1;
      }
      return left.label.localeCompare(right.label, locale.value);
    });
});

function close() {
  emit("close");
}

function serializeFilters(filters: RecordFilters) {
  return JSON.stringify(filters);
}

function syncDraft(filters: RecordFilters) {
  isSyncingDraft.value = true;
  draft.value = cloneRecordFilters(filters);
  queueMicrotask(() => {
    isSyncingDraft.value = false;
  });
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      syncDraft(props.filters);
    }
  },
  { immediate: true },
);

watch(
  () => props.filters,
  (filters) => {
    if (serializeFilters(filters) !== serializeFilters(draft.value)) {
      syncDraft(filters);
    }
  },
  { deep: true },
);

watch(
  draft,
  (filters) => {
    if (!props.open || isSyncingDraft.value) {
      return;
    }

    emit("update:filters", cloneRecordFilters(filters));
  },
  { deep: true },
);

function onWindowKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && settingsDialogOpen.value) {
    requestEscapeQuickClose(event, requestQuickClose, closeSettingsDialog);
    return;
  }

  requestEscapeQuickClose(event, requestQuickClose, close, props.open);
}

if (typeof window !== "undefined") {
  window.addEventListener("keydown", onWindowKeydown);
}

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", onWindowKeydown);
  }
});

function closeSettingsDialog() {
  settingsDialogOpen.value = false;
}

function selectedValues(fieldKey: string) {
  return draft.value.fieldValues[fieldKey] ?? [];
}

function toggleFieldValue(fieldKey: string, value: string) {
  const current = new Set(selectedValues(fieldKey));
  if (current.has(value)) {
    current.delete(value);
  } else {
    current.add(value);
  }

  const nextValues = [...current];
  if (nextValues.length) {
    draft.value.fieldValues = {
      ...draft.value.fieldValues,
      [fieldKey]: nextValues,
    };
    return;
  }

  const nextFieldValues = { ...draft.value.fieldValues };
  delete nextFieldValues[fieldKey];
  draft.value.fieldValues = nextFieldValues;
}

function toggleHiddenField(fieldKey: string) {
  const rootKey = rootFieldKey(fieldKey);
  const current = new Set(props.hiddenFieldKeys.map((key) => rootFieldKey(key)));
  if (current.has(rootKey)) {
    current.delete(rootKey);
  } else {
    current.add(rootKey);
  }

  emit("update:hiddenFieldKeys", [...current]);
}

function clearAllFilters() {
  draft.value = createEmptyRecordFilters();
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[95] bg-[rgba(18,16,13,0.26)] px-4 py-5 backdrop-blur-[2px]"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, close)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="mx-auto flex h-full w-full max-w-[920px] flex-col overflow-hidden border border-[var(--line)] bg-[var(--surface)] shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
        <header class="flex items-start justify-between gap-4 border-b border-[var(--line)] px-5 py-4">
          <div class="min-w-0">
            <p class="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">{{ t("筛选") }}</p>
            <p class="mt-2 text-xl font-semibold text-[var(--ink)]">{{ t("项目内容筛选") }}</p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <button
              type="button"
              class="border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)]"
              @click="settingsDialogOpen = true"
            >
              {{ t("设置") }}
            </button>
            <button
              type="button"
              class="border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)]"
              @click="clearAllFilters"
            >
              {{ t("清空筛选") }}
            </button>
            <button
              type="button"
              class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white"
              @click="emit('close')"
            >
              {{ t("关闭") }}
            </button>
          </div>
        </header>

        <div class="panel-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 py-5">
          <div class="space-y-6">
            <section class="grid gap-4 border-b border-[var(--line)] pb-5 lg:grid-cols-2">
              <div class="space-y-2">
                <p class="text-sm font-semibold text-[var(--ink)]">{{ t("开始时间") }}</p>
                <input
                  v-model="draft.dateFrom"
                  type="datetime-local"
                  class="w-full border border-[var(--line)] bg-white/70 px-3 py-3 text-sm text-[var(--ink)] outline-none"
                />
              </div>

              <div class="space-y-2">
                <p class="text-sm font-semibold text-[var(--ink)]">{{ t("结束时间") }}</p>
                <input
                  v-model="draft.dateTo"
                  type="datetime-local"
                  class="w-full border border-[var(--line)] bg-white/70 px-3 py-3 text-sm text-[var(--ink)] outline-none"
                />
              </div>
            </section>

            <section v-if="visibleFieldOptions.length" class="space-y-5">
              <div
                v-for="field in visibleFieldOptions"
                :key="field.key"
                class="space-y-3 border border-[var(--line)] bg-white/55 px-4 py-4"
              >
                <p class="text-sm font-semibold text-[var(--ink)]">{{ knownLabel(field.label) }}</p>
                <div class="flex flex-wrap gap-2">
                  <button
                    v-for="option in field.values"
                    :key="option.value"
                    type="button"
                    class="border px-3 py-2 text-sm transition"
                    :class="
                      selectedValues(field.key).includes(option.value)
                        ? 'border-[rgba(209,138,68,0.45)] bg-[rgba(209,138,68,0.12)] text-[var(--ink)]'
                        : 'border-[var(--line)] bg-white/70 text-[var(--muted)] hover:text-[var(--ink)]'
                    "
                    @click="toggleFieldValue(field.key, option.value)"
                  >
                    {{ knownLabel(option.label) }}
                    <span class="ml-1 text-xs text-[var(--muted)]">{{ option.count }}</span>
                  </button>
                </div>
              </div>
            </section>

          </div>
        </div>
      </div>
    </div>

    <div
      v-if="open && settingsDialogOpen"
      class="fixed inset-0 z-[110] flex items-center justify-center bg-[rgba(18,16,13,0.30)] px-4 py-5 backdrop-blur-[2px]"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, closeSettingsDialog)"
      @pointercancel="clearBackdropPointerStart"
    >
      <section class="flex max-h-full w-full max-w-[560px] flex-col overflow-hidden border border-[var(--line)] bg-[var(--surface)] shadow-[0_20px_44px_rgba(31,24,18,0.18)]">
        <header class="flex items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
          <p class="text-lg font-semibold text-[var(--ink)]">{{ t("筛选设置") }}</p>
          <button
            type="button"
            class="border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)]"
            @click="closeSettingsDialog"
          >
            {{ t("关闭") }}
          </button>
        </header>

        <div class="panel-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <section class="space-y-3">
            <p class="text-sm font-semibold text-[var(--ink)]">{{ t("字段显示") }}</p>
            <div class="space-y-2">
              <label
                v-for="field in settingFieldOptions"
                :key="field.key"
                class="flex cursor-pointer items-center justify-between gap-3 border border-[var(--line)] bg-white/70 px-3 py-3 text-sm text-[var(--ink)]"
              >
                <span class="min-w-0 truncate">{{ knownLabel(field.label) }}</span>
                <input
                  type="checkbox"
                  class="h-4 w-4 accent-[var(--accent)]"
                  :checked="!hiddenFieldKeySet.has(field.key)"
                  @change="toggleHiddenField(field.key)"
                />
              </label>
            </div>
          </section>
        </div>
      </section>
    </div>
  </Teleport>
</template>
