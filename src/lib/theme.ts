// Farbschema (ID-26): „Leseecke am Abend“ (dunkel, Standard) und „Leseecke am Morgen“ (hell).
// Die Wahl liegt in einem Cookie, damit sie ohne Anmeldung funktioniert und Neuladen übersteht.
// Bewusst ohne cookies() im Layout: das würde unter Cache Components die statische Hülle aller
// Seiten verhindern. Stattdessen setzt ein Inline-Skript das Attribut vor dem ersten Paint.

export const THEME_COOKIE = "bbd_theme";
export const THEMES = ["dark", "light", "system"] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = "dark";

/** Ein Jahr – reine Darstellungs-Einstellung, keine personenbezogenen Daten */
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const THEME_LABELS: Record<Theme, string> = {
  dark: "Dunkel",
  light: "Hell",
  system: "System",
};

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/** Unbekannte oder manipulierte Werte fallen still auf das Standard-Design zurück. */
export function parseTheme(value: unknown): Theme {
  return isTheme(value) ? value : DEFAULT_THEME;
}

/** Liest das Farbschema aus einem `document.cookie`-String. */
export function readThemeCookie(cookieString: string | null | undefined): Theme {
  if (!cookieString) return DEFAULT_THEME;
  for (const part of cookieString.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1 || part.slice(0, eq).trim() !== THEME_COOKIE) continue;
    let value = part.slice(eq + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      return DEFAULT_THEME;
    }
    return parseTheme(value);
  }
  return DEFAULT_THEME;
}

export function serializeThemeCookie(theme: Theme, secure = false): string {
  return `${THEME_COOKIE}=${theme}; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** Reihenfolge des Umschalters im Header: Dunkel → Hell → System → Dunkel */
export function nextTheme(theme: Theme): Theme {
  return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
}

// Läuft synchron im <head>, bevor der Browser etwas zeichnet. Nur erlaubte Werte werden übernommen
// (Whitelist im regulären Ausdruck), alles andere lässt das serverseitige data-theme="dark" stehen.
export const THEME_INIT_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|;\\s*)${THEME_COOKIE}=(${THEMES.join("|")})(?:;|$)/);if(m)document.documentElement.setAttribute("data-theme",m[1])}catch(e){}})()`;
