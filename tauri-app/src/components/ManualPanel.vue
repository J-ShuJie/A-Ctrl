<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import { MANUAL_SECTIONS, type ManualArticleDefinition, type ManualSectionDefinition } from "../lib/manualContent";

interface ManualArticleView {
  id: string;
  title: string;
  steps: Array<{ title: string; body: string }>;
  images: Array<{ src: string; alt: string }>;
  keywords: string[];
}

interface ManualSectionView {
  id: string;
  title: string;
  articles: ManualArticleView[];
  keywords: string[];
}

const props = defineProps<{
  sectionId?: string;
  outlineOpen: boolean;
}>();

const { t } = useAppI18n();
const activeSectionId = ref(MANUAL_SECTIONS[0]?.id ?? "");

const localizedSections = computed<ManualSectionView[]>(() => MANUAL_SECTIONS.map(localizeSection));
const activeSection = computed(
  () => localizedSections.value.find((section) => section.id === activeSectionId.value) ?? localizedSections.value[0] ?? null,
);

watch(
  () => props.sectionId,
  (sectionId) => {
    if (!sectionId) {
      return;
    }

    if (localizedSections.value.some((section) => section.id === sectionId)) {
      activeSectionId.value = sectionId;
    }
  },
  { immediate: true },
);

function localizeSection(section: ManualSectionDefinition): ManualSectionView {
  return {
    id: section.id,
    title: t(section.title),
    articles: section.articles.map(localizeArticle),
    keywords: (section.keywords ?? []).map((keyword) => t(keyword)),
  };
}

function localizeArticle(article: ManualArticleDefinition): ManualArticleView {
  return {
    id: article.id,
    title: t(article.title),
    steps: article.steps.map((step) => ({
      title: t(step.title),
      body: t(step.body),
    })),
    images: (article.images ?? []).map((image) => ({
      src: image.src,
      alt: t(image.alt),
    })),
    keywords: (article.keywords ?? []).map((keyword) => t(keyword)),
  };
}

function selectSection(sectionId: string) {
  activeSectionId.value = sectionId;
}
</script>

<template>
  <section class="manual-panel">
    <div class="manual-panel-layout" :class="{ 'manual-panel-layout-outline-open': outlineOpen }">
      <div class="manual-panel-content">
        <div v-if="activeSection" class="manual-section">
          <header class="manual-section-header">
            <h3>{{ activeSection.title }}</h3>
          </header>

          <div class="manual-article-list">
            <article v-for="article in activeSection.articles" :key="article.id" class="manual-article">
              <h4>{{ article.title }}</h4>

              <div v-if="article.images.length" class="manual-image-grid">
                <figure v-for="image in article.images" :key="image.src" class="manual-image-frame">
                  <img :src="image.src" :alt="image.alt" />
                </figure>
              </div>

              <ol class="manual-step-list">
                <li v-for="(step, index) in article.steps" :key="`${article.id}-${index}`" class="manual-step">
                  <span class="manual-step-index">{{ index + 1 }}</span>
                  <span class="manual-step-body">
                    <span class="manual-step-title">{{ step.title }}</span>
                    <span class="manual-step-text">{{ step.body }}</span>
                  </span>
                </li>
              </ol>
            </article>
          </div>
        </div>

      </div>

      <aside v-show="outlineOpen" class="manual-panel-outline">
        <nav class="manual-outline-list">
          <button
            v-for="section in localizedSections"
            :key="section.id"
            class="manual-outline-item actrl-control-radius"
            :class="{ 'manual-outline-item-active': activeSection?.id === section.id }"
            type="button"
            @click="selectSection(section.id)"
          >
            <span class="min-w-0 truncate">{{ section.title }}</span>
            <span class="manual-outline-count">{{ section.articles.length }}</span>
          </button>
        </nav>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.manual-panel {
  height: 100%;
  min-height: 100%;
  overflow: hidden;
}

.manual-panel-layout {
  display: grid;
  height: 100%;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  transition: grid-template-columns 180ms ease, gap 180ms ease;
}

.manual-panel-layout-outline-open {
  grid-template-columns: minmax(0, 1fr) 12rem;
  gap: 1rem;
}

.manual-panel-content,
.manual-panel-outline {
  min-width: 0;
  min-height: 0;
  border: 1px solid var(--line);
  background: color-mix(in srgb, var(--surface) 82%, white);
}

.manual-panel-content {
  overflow-y: auto;
  padding: 1rem;
}

.manual-panel-outline {
  overflow-y: auto;
  padding: 0.625rem;
}

.manual-section-header {
  border-bottom: 1px solid var(--line);
  padding-bottom: 0.875rem;
}

.manual-section-header h3 {
  color: var(--ink);
  font-size: 1rem;
  font-weight: 700;
}

.manual-article-list {
  display: grid;
  gap: 1rem;
  padding-top: 1rem;
}

.manual-article {
  border: 1px solid var(--line);
  background: white;
  padding: 1rem;
}

.manual-article h4 {
  color: var(--ink);
  font-size: 0.9375rem;
  font-weight: 700;
}

.manual-image-grid {
  display: grid;
  gap: 0.75rem;
  margin-top: 0.875rem;
}

.manual-image-frame {
  overflow: hidden;
  border: 1px solid var(--line);
  background: white;
}

.manual-image-frame img {
  display: block;
  width: 100%;
}

.manual-step-list {
  display: grid;
  gap: 0.625rem;
  margin-top: 0.875rem;
}

.manual-step {
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr);
  gap: 0.75rem;
  border: 1px solid var(--line);
  background: color-mix(in srgb, var(--surface) 72%, white);
  padding: 0.75rem;
}

.manual-step-index {
  color: var(--muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  font-size: 0.75rem;
}

.manual-step-body {
  min-width: 0;
}

.manual-step-title {
  display: block;
  color: var(--ink);
  font-size: 0.875rem;
  font-weight: 700;
}

.manual-step-text {
  display: block;
  margin-top: 0.25rem;
  color: var(--muted);
  font-size: 0.875rem;
  line-height: 1.65;
}

.manual-outline-list {
  display: grid;
  gap: 0.375rem;
}

.manual-outline-item {
  display: grid;
  width: 100%;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  border: 1px solid transparent;
  padding: 0.625rem 0.75rem;
  color: var(--muted);
  font-size: 0.875rem;
  text-align: left;
  transition: background 140ms ease, border-color 140ms ease, color 140ms ease;
}

.manual-outline-item:hover,
.manual-outline-item-active {
  border-color: var(--line);
  background: white;
  color: var(--ink);
}

.manual-outline-count {
  color: var(--muted);
  font-size: 0.75rem;
}

@media (max-width: 900px) {
  .manual-panel-layout,
  .manual-panel-layout-outline-open {
    position: relative;
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }

  .manual-panel-outline {
    position: absolute;
    bottom: 0;
    right: 0;
    top: 0;
    z-index: 5;
    width: min(14rem, 72vw);
    box-shadow: 0 16px 36px rgba(31, 24, 18, 0.16);
  }
}
</style>
