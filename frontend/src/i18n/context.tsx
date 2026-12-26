import React, { createContext, useContext } from "react";
import type { Language } from "../api/types";
import { getTranslations, normalizeLanguage, type Translations } from "./translations";

interface I18nContextValue {
  lang: Language;
  locale: string;
  t: Translations;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  locale: "en-US",
  t: getTranslations("en"),
});

export function I18nProvider({
  language,
  children,
}: {
  language?: string;
  children: React.ReactNode;
}) {
  const lang = normalizeLanguage(language);
  const locale = lang === "pt-BR" ? "pt-BR" : "en-US";
  const t = getTranslations(lang);
  return <I18nContext.Provider value={{ lang, locale, t }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
