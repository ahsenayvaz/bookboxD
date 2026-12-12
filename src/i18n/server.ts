import { lang } from "next/root-params";
import { dictionaries, type Dictionary } from "./index";
import { parseLocale, type Locale } from "./locale";

// Für Server-Komponenten (Layouts, Seiten, loading/not-found): die Sprache steckt im internen
// Root-Parameter [lang], auf den der Proxy jede Anfrage umschreibt. Weil es ein Root-Parameter ist,
// bleiben die Seiten statisch vorrenderbar – je Sprache eine eigene Hülle, kein cookies() nötig.
// Hinweis: next/root-params funktioniert nicht in Server Actions – dort i18n/action.ts verwenden.

export async function getLocale(): Promise<Locale> {
  return parseLocale(await lang());
}

export async function getI18n(): Promise<{ locale: Locale; t: Dictionary }> {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}
