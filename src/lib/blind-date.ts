// ID-28: Blind Date – gemeinsame Hilfen für Server (erste Runde) und Client (weitere Runden)

/** Das Bücherpaar einer Runde; nach dem letzten Paar beginnt der Pool von vorn */
export function pairFor<T>(books: T[], round: number): T[] {
  const n = books.length;
  if (n < 2) return [];
  const first = (round * 2) % n;
  return [books[first], books[(first + 1) % n]];
}

/** URL-Parameter für den gewählten Modus auf /entdecken */
export const MODE_PARAM = "modus";
export const DISCOVER_MODES = ["wischen", "blind-date"] as const;
export type DiscoverMode = (typeof DISCOVER_MODES)[number];

/** Unbekannte Werte fallen still auf „Wischen“ zurück */
export function parseMode(value: string | null | undefined): DiscoverMode {
  return value === "blind-date" ? "blind-date" : "wischen";
}

/** Kleiner, stabiler Hash – damit dasselbe Buch immer denselben allgemeinen Hinweis bekommt */
export function hashString(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Einen von mehreren allgemeinen Hinweisen stabil für ein Buch auswählen */
export function pickVariant<T>(variants: readonly T[], key: string): T {
  return variants[hashString(key) % variants.length];
}
