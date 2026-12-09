"use client";

import { parseTheme, THEME_LABELS, THEMES } from "@/lib/theme";
import { setTheme, useTheme } from "@/lib/theme-client";

const HINTS = {
  dark: "Leseecke am Abend – warmes Holz und Lampenlicht.",
  light: "Leseecke am Morgen – helles Papier und klare Tinte.",
  system: "Folgt automatisch der Einstellung deines Geräts.",
} as const;

// Auswahl in den Einstellungen – wirkt sofort und wird im Browser gespeichert (Cookie „bbd_theme“)
export function ThemeSelect() {
  const theme = useTheme();

  return (
    <div>
      <label htmlFor="theme" className="field-label">
        Farbschema
      </label>
      <select
        id="theme"
        name="theme"
        value={theme}
        onChange={(e) => setTheme(parseTheme(e.target.value))}
        aria-describedby="theme-hint"
        className="field cursor-pointer"
      >
        {THEMES.map((t) => (
          <option key={t} value={t}>
            {t === "system" ? "System (wie dein Gerät)" : THEME_LABELS[t]}
          </option>
        ))}
      </select>
      <p id="theme-hint" className="mt-2 text-sm text-ink-soft">
        {HINTS[theme]} Die Wahl wird nur in diesem Browser gespeichert.
      </p>
    </div>
  );
}
