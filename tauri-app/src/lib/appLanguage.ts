import { computed, ref } from "vue";
import type { AppLanguage } from "../types/library";
import { DE_APP_TEXT_BY_ENGLISH } from "./i18n/de";
import { EN_APP_TEXT } from "./i18n/en";
import { ES_APP_TEXT_BY_ENGLISH } from "./i18n/es";
import { FR_APP_TEXT_BY_ENGLISH } from "./i18n/fr";
import {
  APP_LANGUAGE_DISPLAY_LABELS,
  APP_LANGUAGE_NATIVE_LABELS,
  APP_LANGUAGE_OPTIONS,
} from "./i18n/languages";
import { PT_APP_TEXT_BY_ENGLISH } from "./i18n/pt";
export type { AppLanguageOption } from "./i18n/languages";
export { APP_LANGUAGE_OPTIONS } from "./i18n/languages";

type AppTextParams = Record<string, number | string>;

export const DEFAULT_APP_LANGUAGE: AppLanguage = "zh-CN";

const activeAppLanguage = ref<AppLanguage>(DEFAULT_APP_LANGUAGE);

const APP_TEXT_BY_LANGUAGE: Partial<Record<AppLanguage, Record<string, string>>> = {
  "de-DE": DE_APP_TEXT_BY_ENGLISH,
  "es-ES": ES_APP_TEXT_BY_ENGLISH,
  "pt-BR": PT_APP_TEXT_BY_ENGLISH,
  "fr-FR": FR_APP_TEXT_BY_ENGLISH,
};

const REFERENCE_LABELS_BY_LANGUAGE: Partial<Record<AppLanguage, { image: string; video: string }>> = {
  "en-US": {
    image: "Reference image {index}",
    video: "Reference video {index}",
  },
  "de-DE": {
    image: "Referenzbild {index}",
    video: "Referenzvideo {index}",
  },
  "es-ES": {
    image: "Imagen de referencia {index}",
    video: "Video de referencia {index}",
  },
  "pt-BR": {
    image: "Imagem de referência {index}",
    video: "Vídeo de referência {index}",
  },
  "fr-FR": {
    image: "Image de référence {index}",
    video: "Vidéo de référence {index}",
  },
};

export function isAppLanguage(value: string): value is AppLanguage {
  return APP_LANGUAGE_OPTIONS.some((option) => option.value === value);
}

export function getAppLanguageLabel(language: AppLanguage) {
  return APP_LANGUAGE_OPTIONS.find((option) => option.value === language)?.label ?? language;
}

export function getAppLanguageNativeLabel(language: AppLanguage) {
  return APP_LANGUAGE_NATIVE_LABELS[language];
}

export function getAppLanguageDisplayLabel(language: AppLanguage, displayLanguage: AppLanguage = activeAppLanguage.value) {
  return APP_LANGUAGE_DISPLAY_LABELS[displayLanguage][language];
}

export function setActiveAppLanguage(language: AppLanguage) {
  activeAppLanguage.value = language;
}

export function getActiveAppLanguage() {
  return activeAppLanguage.value;
}

export function getAppLocale(language: AppLanguage = activeAppLanguage.value) {
  return language;
}

function interpolate(template: string, params?: AppTextParams) {
  if (!params) {
    return template;
  }

  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key: string) => {
    const value = params[key];
    return value === undefined ? match : String(value);
  });
}

export function translateAppText(source: string, params?: AppTextParams, language: AppLanguage = activeAppLanguage.value) {
  if (language === "zh-CN") {
    return interpolate(source, params);
  }

  const englishTemplate = EN_APP_TEXT[source] ?? source;
  const template =
    language === "en-US" ? englishTemplate : APP_TEXT_BY_LANGUAGE[language]?.[englishTemplate] ?? englishTemplate;
  return interpolate(template, params);
}

export function translateActiveAppText(source: string, params?: AppTextParams) {
  return translateAppText(source, params, activeAppLanguage.value);
}

export function translateKnownAppLabel(source: string, language: AppLanguage = activeAppLanguage.value) {
  const trimmed = source.trim();

  if (!trimmed) {
    return source;
  }

  const referenceImageMatch = /^参考图(\d+)$/.exec(trimmed);
  if (referenceImageMatch) {
    const referenceLabels = REFERENCE_LABELS_BY_LANGUAGE[language];
    if (referenceLabels) {
      return interpolate(referenceLabels.image, { index: referenceImageMatch[1] });
    }

    return trimmed;
  }

  const referenceVideoMatch = /^参考视频(\d+)$/.exec(trimmed);
  if (referenceVideoMatch) {
    const referenceLabels = REFERENCE_LABELS_BY_LANGUAGE[language];
    if (referenceLabels) {
      return interpolate(referenceLabels.video, { index: referenceVideoMatch[1] });
    }

    return trimmed;
  }

  return translateAppText(trimmed, undefined, language);
}

export function useAppI18n() {
  return {
    language: activeAppLanguage,
    locale: computed(() => getAppLocale(activeAppLanguage.value)),
    t: translateActiveAppText,
    label: translateKnownAppLabel,
  };
}
