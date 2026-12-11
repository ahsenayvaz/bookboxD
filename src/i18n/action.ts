import "server-only";
import { cookies } from "next/headers";
import { dictionaries, type Dictionary } from "./index";
import { DEFAULT_LOCALE, LOCALE_COOKIE, parseLocale, type Locale } from "./locale";

// Für Server Actions: Root-Parameter sind dort nicht verfügbar, daher direkt das Sprach-Cookie lesen.
// Außerhalb einer Anfrage (z. B. in Tests) gilt still die Standardsprache.
export async function getActionLocale(): Promise<Locale> {
  try {
    return parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  } catch {
    return DEFAULT_LOCALE;
  }
}

export async function getActionI18n(): Promise<{ locale: Locale; t: Dictionary }> {
  const locale = await getActionLocale();
  return { locale, t: dictionaries[locale] };
}
