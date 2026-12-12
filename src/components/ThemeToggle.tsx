"use client";

import { useI18n } from "@/i18n/client";
import { nextTheme, type Theme } from "@/lib/theme";
import { setTheme, useTheme } from "@/lib/theme-client";

// Kleiner Umschalter im Header: Dunkel → Hell → System. Das Symbol zeigt die aktuelle Wahl.
export function ThemeToggle() {
  const theme = useTheme();
  const { t } = useI18n();
  const next = nextTheme(theme);
  const label = t.theme.toggle(t.theme.labels[theme], t.theme.labels[next]);

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={label}
      title={label}
      data-theme-choice={theme}
      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-sand transition-colors hover:bg-bark hover:text-cream"
    >
      <ThemeIcon theme={theme} />
    </button>
  );
}

export function ThemeIcon({ theme, className = "h-[18px] w-[18px]" }: { theme: Theme; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {theme === "dark" && <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />}
      {theme === "light" && (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
        </>
      )}
      {theme === "system" && (
        <>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4" />
          <path d="M12 7a3 3 0 0 0 0 6z" fill="currentColor" />
        </>
      )}
    </svg>
  );
}
