"use client";

import { setLocale, useI18n } from "@/i18n/client";
import { LOCALE_NAMES, otherLocale } from "@/i18n/locale";

// ID-25: Kompakter Umschalter im Header neben dem Farbschema. Zeigt das Kürzel der anderen Sprache;
// ein Klick speichert die Wahl im Cookie „bbd_locale“ und lädt die Seite in der neuen Sprache.
export function LanguageSwitcher() {
  const { locale, t } = useI18n();
  const next = otherLocale(locale);
  const label = t.language.switchTo(LOCALE_NAMES[next]);

  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      aria-label={label}
      title={label}
      lang={next}
      data-locale={locale}
      className="flex h-8 min-w-8 shrink-0 cursor-pointer items-center justify-center rounded-full px-1.5 text-[11px] font-bold tracking-wider text-sand uppercase transition-colors hover:bg-bark hover:text-cream"
    >
      {next}
    </button>
  );
}
