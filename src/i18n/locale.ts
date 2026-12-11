// ID-25: Sprache der Oberfläche – Deutsch (Standard) oder Englisch.
// Die Wahl liegt wie das Farbschema in einem Cookie, damit sie ohne Anmeldung funktioniert und Neuladen übersteht.
// Der Proxy liest das Cookie und schreibt jede Anfrage intern auf /de/… bzw. /en/… um (app/[lang]) –
// die sichtbaren URLs bleiben unverändert, und jede Sprache bekommt ihre eigene statische Hülle.

export const LOCALE_COOKIE = "bbd_locale";
export const LOCALES = ["de", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "de";

/** Ein Jahr – reine Darstellungs-Einstellung, keine personenbezogenen Daten */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** BCP-47-Tags für Intl-Formatierung (Zahlen, Datumsangaben) */
export const INTL_LOCALE: Record<Locale, string> = { de: "de-DE", en: "en-US" };

/** Name jeder Sprache in ihrer eigenen Sprache (für Umschalter und Auswahl) */
export const LOCALE_NAMES: Record<Locale, string> = { de: "Deutsch", en: "English" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Unbekannte oder manipulierte Werte fallen still auf Deutsch zurück. */
export function parseLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** Liest die Sprache aus einem `document.cookie`- bzw. `Cookie`-Header-String. */
export function readLocaleCookie(cookieString: string | null | undefined): Locale {
  if (!cookieString) return DEFAULT_LOCALE;
  for (const part of cookieString.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1 || part.slice(0, eq).trim() !== LOCALE_COOKIE) continue;
    let value = part.slice(eq + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      return DEFAULT_LOCALE;
    }
    return parseLocale(value);
  }
  return DEFAULT_LOCALE;
}

export function serializeLocaleCookie(locale: Locale, secure = false): string {
  return `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** Die jeweils andere Sprache – für den kompakten Umschalter im Header */
export function otherLocale(locale: Locale): Locale {
  return locale === "de" ? "en" : "de";
}
