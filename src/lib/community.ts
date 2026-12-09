import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "./db";

// ───────────── ID-23: Top 10 der meistgelesenen Bücher ─────────────

/** Cache-Tag der Top-10-Liste – Bibliotheks-Actions invalidieren ihn, wenn sich „Gelesen“ ändert */
export const TOP_BOOKS_TAG = "top-books";
export const TOP_BOOKS_LIMIT = 10;
/** Erst ab so vielen gelesenen Büchern lohnt sich eine Bestenliste */
export const TOP_BOOKS_MIN = 3;

type CommunityBook = {
  olid: string;
  title: string;
  authors: string[];
  coverId: number | null;
};

export type TopBook = CommunityBook & {
  /** Anzahl der Nutzer, die das Buch als „Gelesen“ markiert haben */
  readCount: number;
  /** Zuletzt abgeschlossene Lektüre (Tie-Break) */
  lastFinishedAt: Date | null;
};

const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, "de");

// Reihenfolge: meiste Leser, dann zuletzt fertig gelesen (ohne Datum ans Ende), dann Titel
export function rankTopBooks(books: TopBook[], limit = TOP_BOOKS_LIMIT): TopBook[] {
  return [...books]
    .sort(
      (a, b) =>
        b.readCount - a.readCount ||
        (b.lastFinishedAt?.getTime() ?? -Infinity) - (a.lastFinishedAt?.getTime() ?? -Infinity) ||
        byTitle(a, b),
    )
    .slice(0, limit);
}

const BOOK_SELECT = { id: true, olid: true, title: true, authors: true, coverId: true } as const;

export async function getTopBooks(): Promise<TopBook[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TOP_BOOKS_TAG);

  // Schritt 1: die zehn meistgelesenen Bücher bestimmen die Mindestanzahl für Platz 10
  const top = await prisma.libraryEntry.groupBy({
    by: ["bookId"],
    where: { status: "READ" },
    _count: { _all: true },
    _max: { finishedAt: true },
    orderBy: { _count: { bookId: "desc" } },
    take: TOP_BOOKS_LIMIT,
  });
  // Schritt 2: alle Bücher mit mindestens so vielen Lesern wie Platz 10 laden, damit der Tie-Break vollständig ist
  const groups =
    top.length < TOP_BOOKS_LIMIT
      ? top
      : await prisma.libraryEntry.groupBy({
          by: ["bookId"],
          where: { status: "READ" },
          _count: { _all: true },
          _max: { finishedAt: true },
          having: { bookId: { _count: { gte: top[TOP_BOOKS_LIMIT - 1]._count._all } } },
          orderBy: { _count: { bookId: "desc" } },
        });
  if (groups.length === 0) return [];

  const books = await prisma.book.findMany({
    where: { id: { in: groups.map((g) => g.bookId) } },
    select: BOOK_SELECT,
  });
  const byId = new Map(books.map((b) => [b.id, b]));

  return rankTopBooks(
    groups.flatMap((g) => {
      const book = byId.get(g.bookId);
      if (!book) return [];
      const { olid, title, authors, coverId } = book;
      return [{ olid, title, authors, coverId, readCount: g._count._all, lastFinishedAt: g._max.finishedAt }];
    }),
  );
}
