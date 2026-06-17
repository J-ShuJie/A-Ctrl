import { MANUAL_SECTIONS, type ManualArticleDefinition, type ManualSectionDefinition } from "./manualContent";

export type AssistantContextKind =
  | "browse"
  | "detail"
  | "search"
  | "compare"
  | "assetReuse"
  | "duplicate"
  | "import"
  | "create"
  | "edit"
  | "settings"
  | "filter"
  | "export";

export interface AssistantManualResult {
  id: string;
  sectionId: string;
  articleId: string;
  sectionTitle: string;
  title: string;
  summary: string;
  keywords: string[];
}

type Translate = (source: string) => string;

function normalizeManualSearch(value: string) {
  return value.trim().toLocaleLowerCase();
}

function localizeArticle(t: Translate, section: ManualSectionDefinition, article: ManualArticleDefinition): AssistantManualResult {
  const firstStep = article.steps[0];
  return {
    id: `${section.id}:${article.id}`,
    sectionId: section.id,
    articleId: article.id,
    sectionTitle: t(section.title),
    title: t(article.title),
    summary: firstStep ? t(firstStep.body) : "",
    keywords: [
      ...(section.keywords ?? []).map((keyword) => t(keyword)),
      ...(article.keywords ?? []).map((keyword) => t(keyword)),
      ...article.steps.flatMap((step) => [t(step.title), t(step.body)]),
      ...(article.images ?? []).map((image) => t(image.alt)),
    ],
  };
}

export function buildAssistantManualResults(t: Translate) {
  return MANUAL_SECTIONS.flatMap((section) => section.articles.map((article) => localizeArticle(t, section, article)));
}

function resultSearchText(result: AssistantManualResult) {
  return normalizeManualSearch([
    result.sectionTitle,
    result.title,
    result.summary,
    ...result.keywords,
  ].join(" "));
}

export function searchAssistantManual(query: string, t: Translate, limit = 5) {
  const normalizedQuery = normalizeManualSearch(query);
  if (!normalizedQuery) {
    return [] as AssistantManualResult[];
  }

  return buildAssistantManualResults(t)
    .filter((result) => resultSearchText(result).includes(normalizedQuery))
    .slice(0, limit);
}

export function suggestedManualSectionIds(contextKind: AssistantContextKind) {
  switch (contextKind) {
    case "import":
      return ["import-guides", "quick-start"];
    case "detail":
    case "edit":
      return ["project-detail", "quick-start"];
    case "create":
      return ["quick-start", "project-detail"];
    case "search":
    case "filter":
      return ["search-filter", "project-detail"];
    case "export":
      return ["export-backup", "project-detail"];
    case "duplicate":
    case "assetReuse":
      return ["advanced-tools", "project-detail"];
    case "settings":
      return ["overview", "export-backup"];
    case "compare":
      return ["organizing", "project-detail"];
    case "browse":
    default:
      return ["overview", "quick-start", "import-guides"];
  }
}

export function suggestAssistantManualResults(contextKind: AssistantContextKind, t: Translate, limit = 3) {
  const sectionIds = suggestedManualSectionIds(contextKind);
  const sectionRank = new Map(sectionIds.map((sectionId, index) => [sectionId, index]));

  return buildAssistantManualResults(t)
    .filter((result) => sectionRank.has(result.sectionId))
    .sort((left, right) => (sectionRank.get(left.sectionId) ?? 99) - (sectionRank.get(right.sectionId) ?? 99))
    .slice(0, limit);
}
