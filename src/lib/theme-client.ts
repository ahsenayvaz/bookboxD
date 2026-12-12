"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { DEFAULT_THEME, readThemeCookie, serializeThemeCookie, type Theme } from "./theme";

// Kleiner Store, damit Header-Umschalter und Auswahl in den Einstellungen synchron bleiben.
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): Theme {
  return readThemeCookie(document.cookie);
}

// Der Server kennt das Cookie nicht (statische Hülle) → hydriert wird mit dem Standard,
// danach rendert React sofort mit dem echten Wert nach.
function getServerSnapshot(): Theme {
  return DEFAULT_THEME;
}

export function setTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.cookie = serializeThemeCookie(theme, window.location.protocol === "https:");
  listeners.forEach((listener) => listener());
}

export function useTheme(): Theme {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Im Strict Mode (nur Entwicklung) setzt React beim erneuten Mounten die Attribute von <html>
  // zurück und entfernt das vom Inline-Skript gesetzte data-theme – hier vor dem Paint erneuern.
  // Bewusst direkt aus dem Cookie gelesen: beim Hydrieren steht in `theme` noch der Server-Standard.
  useLayoutEffect(() => {
    const stored = getSnapshot();
    if (document.documentElement.getAttribute("data-theme") !== stored) {
      document.documentElement.setAttribute("data-theme", stored);
    }
  }, [theme]);

  return theme;
}
