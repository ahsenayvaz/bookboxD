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

