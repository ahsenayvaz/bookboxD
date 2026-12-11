"use client";

import { setLocale, useI18n } from "@/i18n/client";
import { LOCALE_NAMES, LOCALES, parseLocale } from "@/i18n/locale";

// ID-25: Auswahl in den Einstellungen – speichert die Sprache im Cookie „bbd_locale“ und lädt neu
export function LanguageSelect() {
  const { locale, t } = useI18n();

  return (
    <div>
      <label htmlFor="language" className="field-label">
        {t.language.label}
      </label>
      <select
        id="language"
        name="language"
        value={locale}
        onChange={(e) => {
          const next = parseLocale(e.target.value);
          if (next !== locale) setLocale(next);
        }}
        aria-describedby="language-hint"
        className="field cursor-pointer"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={l}>
            {LOCALE_NAMES[l]}
          </option>
        ))}
      </select>
      <p id="language-hint" className="mt-2 text-sm text-ink-soft">
        {t.language.hint}
      </p>
    </div>
  );
}
