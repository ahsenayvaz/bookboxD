import { INTL_LOCALE, type Locale } from "./locale";

// Sprachabhängige Formatierung (ersetzt die festen toLocaleString("de-DE")-Aufrufe)

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions) {
  return value.toLocaleString(INTL_LOCALE[locale], options);
}

export function formatDate(date: Date, locale: Locale, options?: Intl.DateTimeFormatOptions) {
  return date.toLocaleDateString(INTL_LOCALE[locale], options);
}

/** „2026-12“ → „Dezember 2026“ bzw. „December 2026“ */
export function formatMonthKey(month: string, locale: Locale) {
  const [year, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, m - 1, 1)),
  );
}

/** Kurzer Wochentag eines Kalendertags (YYYY-MM-DD), z. B. „Mo.“ bzw. „Mon“ */
export function formatWeekday(day: string, locale: Locale) {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: "short", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
}
