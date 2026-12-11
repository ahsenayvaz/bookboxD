"use client";

import { createContext, use } from "react";
import { dictionaries, type Dictionary } from "./index";
import { DEFAULT_LOCALE, type Locale, serializeLocaleCookie } from "./locale";

// Für Client-Komponenten: das Root-Layout setzt die Sprache einmal per Provider.
// Ohne Provider (z. B. in Komponententests) gilt Deutsch.
const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export function useI18n(): { locale: Locale; t: Dictionary } {
  const locale = use(LocaleContext);
  return { locale, t: dictionaries[locale] };
}

// Sprache wechseln: Cookie setzen und die Seite neu laden. Der Proxy liefert danach die statische
// Hülle der neuen Sprache aus; der Client-Router-Cache mit Inhalten der alten Sprache wird dabei verworfen.
export function setLocale(locale: Locale, reload: () => void = () => window.location.reload()) {
  document.cookie = serializeLocaleCookie(locale, window.location.protocol === "https:");
  reload();
}
