import type { AppLanguage } from "../../types/library";

export interface AppLanguageOption {
  value: AppLanguage;
  label: string;
}

export const APP_LANGUAGE_OPTIONS: AppLanguageOption[] = [
  { value: "zh-CN", label: "中文" },
  { value: "en-US", label: "English" },
  { value: "de-DE", label: "Deutsch" },
  { value: "es-ES", label: "Español" },
  { value: "pt-BR", label: "Português" },
  { value: "fr-FR", label: "Français" },
];

export const APP_LANGUAGE_NATIVE_LABELS: Record<AppLanguage, string> = {
  "zh-CN": "中文",
  "en-US": "English",
  "de-DE": "Deutsch",
  "es-ES": "Español",
  "pt-BR": "Português",
  "fr-FR": "Français",
};

export const APP_LANGUAGE_DISPLAY_LABELS: Record<AppLanguage, Record<AppLanguage, string>> = {
  "zh-CN": {
    "zh-CN": "中文",
    "en-US": "英语",
    "de-DE": "德语",
    "es-ES": "西班牙语",
    "pt-BR": "葡萄牙语",
    "fr-FR": "法语",
  },
  "en-US": {
    "zh-CN": "Chinese",
    "en-US": "English",
    "de-DE": "German",
    "es-ES": "Spanish",
    "pt-BR": "Portuguese",
    "fr-FR": "French",
  },
  "de-DE": {
    "zh-CN": "Chinesisch",
    "en-US": "Englisch",
    "de-DE": "Deutsch",
    "es-ES": "Spanisch",
    "pt-BR": "Portugiesisch",
    "fr-FR": "Französisch",
  },
  "es-ES": {
    "zh-CN": "Chino",
    "en-US": "Inglés",
    "de-DE": "Alemán",
    "es-ES": "Español",
    "pt-BR": "Portugués",
    "fr-FR": "Francés",
  },
  "pt-BR": {
    "zh-CN": "Chinês",
    "en-US": "Inglês",
    "de-DE": "Alemão",
    "es-ES": "Espanhol",
    "pt-BR": "Português",
    "fr-FR": "Francês",
  },
  "fr-FR": {
    "zh-CN": "Chinois",
    "en-US": "Anglais",
    "de-DE": "Allemand",
    "es-ES": "Espagnol",
    "pt-BR": "Portugais",
    "fr-FR": "Français",
  },
};
