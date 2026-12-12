"use client";

import { useI18n } from "@/i18n/client";
import { parseTheme, THEMES } from "@/lib/theme";
import { setTheme, useTheme } from "@/lib/theme-client";

// Auswahl in den Einstellungen – wirkt sofort und wird im Browser gespeichert (Cookie „bbd_theme“)
export function ThemeSelect() {
  const theme = useTheme();
  const { t } = useI18n();

  return (
    <div>
      <label htmlFor="theme" className="field-label">
        {t.theme.label}
      </label>
      <select
        id="theme"
        name="theme"
        value={theme}
        onChange={(e) => setTheme(parseTheme(e.target.value))}
        aria-describedby="theme-hint"
        className="field cursor-pointer"
      >
        {THEMES.map((option) => (
          <option key={option} value={option}>
            {option === "system" ? t.theme.systemOption : t.theme.labels[option]}
          </option>
        ))}
      </select>
      <p id="theme-hint" className="mt-2 text-sm text-ink-soft">
        {t.theme.hints[theme]} {t.theme.stored}
      </p>
    </div>
  );
}
