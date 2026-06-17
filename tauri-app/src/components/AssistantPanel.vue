<script setup lang="ts">
import { BookOpen, Plus, Search, Upload, X } from "lucide-vue-next";
import { computed, ref } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import {
  searchAssistantManual,
  suggestAssistantManualResults,
  type AssistantContextKind,
  type AssistantManualResult,
} from "../lib/assistantManual";

const props = defineProps<{
  contextKind: AssistantContextKind;
  contextLabel: string;
  selectedRecordTitle?: string;
}>();

const emit = defineEmits<{
  close: [];
  openManual: [sectionId?: string];
  openImport: [];
  openCreate: [];
}>();

const { t } = useAppI18n();
const manualQuery = ref("");

const contextTitle = computed(() => props.selectedRecordTitle?.trim() || props.contextLabel);
const manualResults = computed(() => {
  const query = manualQuery.value.trim();
  return query
    ? searchAssistantManual(query, t, 5)
    : suggestAssistantManualResults(props.contextKind, t, 3);
});

function openManualResult(result: AssistantManualResult) {
  emit("openManual", result.sectionId);
}
</script>

<template>
  <section class="assistant-panel" @pointerdown.stop>
    <header class="assistant-panel-header">
      <div class="min-w-0">
        <div class="assistant-panel-title">Ailu</div>
        <div class="assistant-panel-context">{{ contextTitle }}</div>
      </div>
      <button class="assistant-icon-button" type="button" @click="emit('close')">
        <X class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
      </button>
    </header>

    <div class="assistant-actions">
      <button class="assistant-action-button" type="button" @click="emit('openManual')">
        <BookOpen class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
        <span>{{ t("使用手册") }}</span>
      </button>
      <button class="assistant-action-button" type="button" @click="emit('openImport')">
        <Upload class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
        <span>{{ t("导入") }}</span>
      </button>
      <button class="assistant-action-button" type="button" @click="emit('openCreate')">
        <Plus class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
        <span>{{ t("新建项目") }}</span>
      </button>
    </div>

    <label class="assistant-search">
      <Search class="h-4 w-4 shrink-0 text-[var(--muted)]" :stroke-width="1.9" aria-hidden="true" />
      <input
        v-model="manualQuery"
        class="min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--muted)]"
        type="search"
        :placeholder="t('搜索手册')"
      />
    </label>

    <div class="assistant-results">
      <button
        v-for="result in manualResults"
        :key="result.id"
        class="assistant-result"
        type="button"
        @click="openManualResult(result)"
      >
        <span class="assistant-result-title">{{ result.title }}</span>
        <span class="assistant-result-section">{{ result.sectionTitle }}</span>
        <span v-if="result.summary" class="assistant-result-summary">{{ result.summary }}</span>
      </button>
      <div v-if="!manualResults.length" class="assistant-empty">{{ t("无匹配结果") }}</div>
    </div>
  </section>
</template>

<style scoped>
.assistant-panel {
  width: min(340px, calc(100vw - 32px));
  border: 1px solid var(--line);
  background: color-mix(in srgb, var(--surface) 94%, white);
  box-shadow: 0 18px 42px rgba(31, 24, 18, 0.18);
}

.assistant-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-bottom: 1px solid var(--line);
  padding: 0.875rem;
}

.assistant-panel-title {
  color: var(--ink);
  font-size: 0.9375rem;
  font-weight: 700;
}

.assistant-panel-context {
  margin-top: 0.125rem;
  overflow: hidden;
  color: var(--muted);
  font-size: 0.75rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.assistant-icon-button {
  display: grid;
  width: 2rem;
  height: 2rem;
  flex-shrink: 0;
  place-items: center;
  border: 1px solid transparent;
  color: var(--muted);
  transition: background 140ms ease, color 140ms ease;
}

.assistant-icon-button:hover {
  background: rgba(28, 22, 14, 0.06);
  color: var(--ink);
}

.assistant-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  padding: 0.875rem 0.875rem 0;
}

.assistant-action-button {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  border: 1px solid var(--line);
  background: white;
  padding: 0.5rem 0.375rem;
  color: var(--ink);
  font-size: 0.75rem;
  transition: background 140ms ease, border-color 140ms ease;
}

.assistant-action-button:hover {
  border-color: color-mix(in srgb, var(--ink) 18%, var(--line));
  background: rgba(28, 22, 14, 0.04);
}

.assistant-search {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0.875rem;
  border: 1px solid var(--line);
  background: white;
  padding: 0.625rem 0.75rem;
}

.assistant-results {
  display: grid;
  max-height: min(360px, calc(100vh - 220px));
  gap: 0.5rem;
  overflow-y: auto;
  padding: 0 0.875rem 0.875rem;
}

.assistant-result {
  display: grid;
  gap: 0.25rem;
  border: 1px solid var(--line);
  background: white;
  padding: 0.75rem;
  text-align: left;
  transition: background 140ms ease, border-color 140ms ease;
}

.assistant-result:hover {
  border-color: color-mix(in srgb, var(--ink) 18%, var(--line));
  background: color-mix(in srgb, var(--surface) 70%, white);
}

.assistant-result-title {
  color: var(--ink);
  font-size: 0.875rem;
  font-weight: 700;
}

.assistant-result-section {
  color: var(--muted);
  font-size: 0.75rem;
}

.assistant-result-summary {
  display: -webkit-box;
  overflow: hidden;
  color: var(--muted);
  font-size: 0.8125rem;
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.assistant-empty {
  border: 1px solid var(--line);
  background: white;
  padding: 0.75rem;
  color: var(--muted);
  font-size: 0.8125rem;
}
</style>
