import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "./db";
import { todayKey } from "./stats";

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

// ───────────── ID-27: Buch des Monats ─────────────

/** Abstimmungsmonat „YYYY-MM“ in der Zeitzone der Nutzer (Europe/Istanbul) */
export function currentMonthKey() {
  return todayKey().slice(0, 7);
}

const parseMonth = (month: string) => month.split("-").map(Number) as [number, number];

export function previousMonthKey(month: string) {
  const [year, m] = parseMonth(month);
  return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`;
}

/** „2026-12“ → „Dezember 2026“ */
export function formatMonth(month: string) {
  const [year, m] = parseMonth(month);
  return new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, m - 1, 1)),
  );
}

/** Letzter Kalendertag des Monats – bis dahin läuft die Abstimmung */
export function lastDayOfMonth(month: string) {
  const [year, m] = parseMonth(month);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
}

export type VotedBook = CommunityBook & {
  votes: number;
  /** Zeitpunkt der letzten noch gültigen Stimme für dieses Buch */
  lastVoteAt: Date;
};

/*
 * Gleichstand-Regel: Bei gleicher Stimmenzahl gewinnt das Buch, das diese Stimmenzahl zuerst erreicht hat –
 * also das Buch, dessen letzte (noch gültige) Stimme am frühesten abgegeben wurde. Eine verschobene Stimme
 * zählt ab dem Zeitpunkt des Verschiebens (updatedAt); da updatedAt nie vor createdAt liegt, genügt
 * max(updatedAt). Ist auch dieser Zeitpunkt gleich, entscheidet der Titel (alphabetisch).
 */
export function rankVotes(books: VotedBook[]): VotedBook[] {
  return [...books].sort(
    (a, b) => b.votes - a.votes || a.lastVoteAt.getTime() - b.lastVoteAt.getTime() || byTitle(a, b),
  );
}

// Live-Rangliste eines Monats (ungecacht)
export async function getMonthRanking(month: string): Promise<VotedBook[]> {
  const groups = await prisma.bookVote.groupBy({
    by: ["bookId"],
    where: { month },
    _count: { _all: true },
    _max: { updatedAt: true },
  });
  if (groups.length === 0) return [];

  const books = await prisma.book.findMany({
    where: { id: { in: groups.map((g) => g.bookId) } },
    select: BOOK_SELECT,
  });
  const byId = new Map(books.map((b) => [b.id, b]));

  return rankVotes(
    groups.flatMap((g) => {
      const book = byId.get(g.bookId);
      if (!book || !g._max.updatedAt) return [];
      const { olid, title, authors, coverId } = book;
      return [{ olid, title, authors, coverId, votes: g._count._all, lastVoteAt: g._max.updatedAt }];
    }),
  );
}

// Sieger eines abgeschlossenen Monats – die Stimmen ändern sich nicht mehr, daher länger gecacht
export async function getMonthWinner(month: string): Promise<VotedBook | null> {
  "use cache";
  cacheLife("hours");

  return (await getMonthRanking(month))[0] ?? null;
}

/** Buch, dem der Nutzer im angegebenen Monat seine Stimme gegeben hat */
export async function getUserVote(userId: string, month: string) {
  const vote = await prisma.bookVote.findUnique({
    where: { userId_month: { userId, month } },
    select: { book: { select: { olid: true, title: true } } },
  });
  return vote?.book ?? null;
}

export function countVotes(olid: string, month: string) {
  return prisma.bookVote.count({ where: { month, book: { olid } } });
}
