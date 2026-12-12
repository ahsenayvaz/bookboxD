import { de, type Dictionary } from "./de";
import { en } from "./en";
import type { Locale } from "./locale";

export type { Dictionary } from "./de";
export * from "./format";
export * from "./locale";

// Beide Wörterbücher sind klein und werden statisch eingebunden – so funktionieren sie gleichermaßen
// in Server- und Client-Komponenten, ohne dass das Wörterbuch über das RSC-Payload wandern muss.
export const dictionaries: Record<Locale, Dictionary> = { de, en };

export function getDictionaryFor(locale: Locale): Dictionary {
  return dictionaries[locale];
}
