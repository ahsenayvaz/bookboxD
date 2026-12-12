import "server-only";
import type { Locale } from "@/i18n";
import { prisma } from "./db";
import {
  type BookSummary,
  getBook,
  getSubjectBooks,
  getTeaserFacts,
  getTrendingBooks,
  subjectSlug,
} from "./openlibrary";
import { buildTeaser, genericTeaser, type Teaser, type TeaserBook } from "./teaser";

// Entdecken (ID-24 Wischgeste, ID-28 Blind Date): gemeinsamer Empfehlungspool

/** So viele gelesene/aktuelle Bücher werden nach ihren Themen befragt (je ein gecachter Open-Library-Aufruf) */
export const SEED_BOOKS = 4;
/** Höchstens so viele Themen fließen in die Empfehlungen ein */
export const MAX_SUBJECTS = 3;
/** Obergrenze des Empfehlungspools */
export const POOL_SIZE = 40;

// Allgemeine bzw. technische Open-Library-Themen, die nichts über den Geschmack verraten
const GENERIC_SUBJECTS = new Set([
  "fiction",
  "general",
  "literature",
  "novel",
  "novels",
  "accessible_book",
  "protected_daisy",
  "in_library",
  "lending_library",
  "large_type_books",
  "open_library_staff_picks",
  "long_now_manual_for_civilization",
  "reading_level_grade_7",
  "fiction_general",
]);

export type Recommendations = {
  books: BookSummary[];
  /** Themen, aus denen die Empfehlungen stammen – leer bei der Trend-Ausweichliste */
  subjects: string[];
  personalized: boolean;
};

/** Häufigste aussagekräftige Themen der übergebenen Bücher (Reihenfolge der Bücher bricht Gleichstände) */
export async function getFavoriteSubjects(olids: string[], max = MAX_SUBJECTS): Promise<string[]> {
  const results = await Promise.allSettled(olids.map((olid) => getBook(olid)));
  const counts = new Map<string, { label: string; count: number; first: number }>();
  let position = 0;

  for (const result of results) {
    if (result.status !== "fulfilled" || !result.value) continue;
    for (const subject of new Set(result.value.subjects)) {
      const key = subjectSlug(subject);
      if (!key || GENERIC_SUBJECTS.has(key)) continue;
      const entry = counts.get(key);
      if (entry) entry.count++;
      else counts.set(key, { label: subject, count: 1, first: position++ });
    }
  }

  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.first - b.first)
    .slice(0, max)
    .map((s) => s.label);
}

/** Listen reihum zusammenführen, damit kein Thema den Stapel dominiert; doppelte und ausgeschlossene Bücher fallen weg */
export function interleave(lists: BookSummary[][], exclude: Set<string>, limit = POOL_SIZE) {
  const seen = new Set(exclude);
  const result: BookSummary[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));

  for (let i = 0; i < longest && result.length < limit; i++) {
    for (const list of lists) {
      const book = list[i];
      if (!book || seen.has(book.olid)) continue;
      seen.add(book.olid);
      result.push(book);
      if (result.length >= limit) break;
    }
  }
  return result;
}

async function trendingFallback(exclude: Set<string>): Promise<Recommendations> {
  const trending = await getTrendingBooks();
  return { books: interleave([trending], exclude), subjects: [], personalized: false };
}

/**
 * Empfehlungen für Nutzer:in `userId` (oder Gäste bei `null`):
 * Themen aus gelesenen/aktuellen Büchern → passende Bücher, ohne Bücher aus der eigenen Bibliothek.
 * Ohne Lesehistorie, ohne passende Themen oder für Gäste: aktuelle Trend-Bücher.
 */
export async function getRecommendations(userId: string | null): Promise<Recommendations> {
  if (!userId) return trendingFallback(new Set());

  const entries = await prisma.libraryEntry.findMany({
    where: { userId },
    // Gut bewertete und zuletzt bearbeitete Bücher prägen den Geschmack am stärksten
    orderBy: [{ rating: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
    select: { status: true, book: { select: { olid: true } } },
  });

  const library = new Set(entries.map((e) => e.book.olid));
  const seeds = entries
    .filter((e) => e.status === "READ" || e.status === "READING")
    .slice(0, SEED_BOOKS)
    .map((e) => e.book.olid);
  if (seeds.length === 0) return trendingFallback(library);

  const subjects = await getFavoriteSubjects(seeds);
  if (subjects.length === 0) return trendingFallback(library);

  const lists = await Promise.all(subjects.map((s) => getSubjectBooks(s)));
  const books = interleave(lists, library);
  if (books.length === 0) return trendingFallback(library);

  return { books, subjects, personalized: true };
}

/**
 * Pool auf Wischstapel (ID-24) und Blind Date (ID-28) aufteilen, damit beide möglichst verschiedene Bücher zeigen.
 * Bei kleinen Pools teilen sich beide alle Bücher; das Blind Date zieht dann von hinten.
 */
export function splitPool(books: BookSummary[]) {
  if (books.length < 8) return { swipe: books, blindDate: [...books].reverse() };
  const blindCount = Math.max(4, Math.floor(books.length / 3 / 2) * 2);
  return { swipe: books.slice(0, books.length - blindCount), blindDate: books.slice(books.length - blindCount) };
}

// ───────────── Blind Date (ID-28): Teaser je Runde ─────────────

/** Teaser werden immer nur für ein Paar (eine Runde) geladen */
export const TEASER_BATCH = 2;

/**
 * Teaser für die Bücher einer Blind-Date-Runde. Wirft nie: Fehlt etwas oder läuft eine Anfrage in den
 * Timeout, bekommt das Buch einen Themen- oder allgemeinen Hinweis.
 */
export async function getTeasers(books: TeaserBook[], locale: Locale): Promise<Record<string, Teaser>> {
  const entries = await Promise.all(
    books.slice(0, TEASER_BATCH).map(async (book) => {
      const facts = await getTeaserFacts(book.olid).catch(() => null);
      try {
        return [book.olid, buildTeaser(book, facts, locale)] as const;
      } catch {
        return [book.olid, genericTeaser(book.olid, locale)] as const;
      }
    }),
  );
  return Object.fromEntries(entries);
}
