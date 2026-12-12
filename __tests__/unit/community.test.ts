import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, cacheLifeMock, cacheTagMock } = vi.hoisted(() => ({
  prismaMock: {
    libraryEntry: {
      groupBy: vi.fn(),
    },
    book: {
      findMany: vi.fn(),
    },
    bookVote: {
      groupBy: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
    },
  },
  cacheLifeMock: vi.fn(),
  cacheTagMock: vi.fn(),
}));

vi.mock("next/cache", () => ({
  cacheLife: (...args: unknown[]) => cacheLifeMock(...args),
  cacheTag: (...args: unknown[]) => cacheTagMock(...args),
}));

vi.mock("@/lib/db", () => ({
  prisma: prismaMock,
}));

import {
  TOP_BOOKS_TAG,
  countVotes,
  currentMonthKey,
  formatMonth,
  getMonthRanking,
  getMonthWinner,
  getTopBooks,
  getUserVote,
  lastDayOfMonth,
  previousMonthKey,
  rankTopBooks,
  rankVotes,
  type TopBook,
  type VotedBook,
} from "@/lib/community";

const book = (olid: string, title: string, readCount: number, lastFinishedAt: string | null): TopBook => ({
  olid,
  title,
  authors: [],
  coverId: null,
  readCount,
  lastFinishedAt: lastFinishedAt ? new Date(lastFinishedAt) : null,
});

const group = (bookId: string, count: number, finishedAt: string | null) => ({
  bookId,
  _count: { _all: count },
  _max: { finishedAt: finishedAt ? new Date(finishedAt) : null },
});

describe("Top 10 der meistgelesenen Bücher (ID-23)", () => {
  beforeEach(() => {
    prismaMock.libraryEntry.groupBy.mockReset();
    prismaMock.book.findMany.mockReset();
  });

  it("sortiert nach Anzahl der Leser, dann zuletzt beendet, dann Titel", () => {
    const ranked = rankTopBooks([
      book("OL1W", "Zebra", 2, "2026-11-01T10:00:00Z"),
      book("OL2W", "Momo", 5, "2026-01-01T10:00:00Z"),
      book("OL3W", "Alpha", 2, "2026-11-01T10:00:00Z"),
      book("OL4W", "Dune", 2, "2026-12-01T10:00:00Z"),
      book("OL5W", "Emil", 2, null),
    ]);
    // Momo (5) vor allen mit 2; bei 2: Dune (Dezember) vor Alpha/Zebra (gleicher Zeitpunkt → Titel), ohne Datum zuletzt
    expect(ranked.map((b) => b.title)).toEqual(["Momo", "Dune", "Alpha", "Zebra", "Emil"]);
  });

  it("begrenzt die Liste auf zehn Bücher", () => {
    const many = Array.from({ length: 14 }, (_, i) => book(`OL${i}W`, `Buch ${i}`, i, null));
    const ranked = rankTopBooks(many);
    expect(ranked).toHaveLength(10);
    expect(ranked[0].readCount).toBe(13);
    expect(ranked[9].readCount).toBe(4);
  });

  it("lädt gelesene Bücher, ist gecacht und mit dem Tag top-books versehen", async () => {
    prismaMock.libraryEntry.groupBy.mockResolvedValueOnce([
      group("b1", 1, "2026-10-01T00:00:00Z"),
      group("b2", 3, "2026-09-01T00:00:00Z"),
      group("b3", 1, "2026-11-01T00:00:00Z"),
      group("b_deleted", 9, null),
    ]);
    prismaMock.book.findMany.mockResolvedValueOnce([
      { id: "b1", olid: "OL1W", title: "Momo", authors: ["Michael Ende"], coverId: 1 },
      { id: "b2", olid: "OL2W", title: "Dune", authors: ["Frank Herbert"], coverId: 2 },
      { id: "b3", olid: "OL3W", title: "Emil", authors: [], coverId: null },
    ]);

    const top = await getTopBooks();

    expect(cacheLifeMock).toHaveBeenCalledWith("minutes");
    expect(cacheTagMock).toHaveBeenCalledWith(TOP_BOOKS_TAG);
    expect(prismaMock.libraryEntry.groupBy).toHaveBeenCalledTimes(1);
    expect(prismaMock.libraryEntry.groupBy.mock.calls[0][0]).toMatchObject({
      by: ["bookId"],
      where: { status: "READ" },
      take: 10,
    });
    // Nicht (mehr) vorhandene Bücher werden übersprungen
    expect(top).toEqual([
      { olid: "OL2W", title: "Dune", authors: ["Frank Herbert"], coverId: 2, readCount: 3, lastFinishedAt: new Date("2026-09-01T00:00:00Z") },
      { olid: "OL3W", title: "Emil", authors: [], coverId: null, readCount: 1, lastFinishedAt: new Date("2026-11-01T00:00:00Z") },
      { olid: "OL1W", title: "Momo", authors: ["Michael Ende"], coverId: 1, readCount: 1, lastFinishedAt: new Date("2026-10-01T00:00:00Z") },
    ]);
  });

  it("lädt bei Gleichstand auf Platz 10 alle gleichauf liegenden Bücher nach", async () => {
    const firstTen = Array.from({ length: 10 }, (_, i) => group(`b${i}`, 10 - i, null));
    // Platz 10 hat 1 Leser; insgesamt gibt es zwei weitere Bücher mit 1 Leser
    const all = [...firstTen, group("b10", 1, "2026-12-01T00:00:00Z"), group("b11", 1, null)];
    prismaMock.libraryEntry.groupBy.mockResolvedValueOnce(firstTen).mockResolvedValueOnce(all);
    prismaMock.book.findMany.mockResolvedValueOnce(
      all.map((g) => ({ id: g.bookId, olid: `OL${g.bookId}W`, title: `Titel ${g.bookId}`, authors: [], coverId: null })),
    );

    const top = await getTopBooks();

    expect(prismaMock.libraryEntry.groupBy).toHaveBeenCalledTimes(2);
    expect(prismaMock.libraryEntry.groupBy.mock.calls[1][0].having).toEqual({ bookId: { _count: { gte: 1 } } });
    expect(top).toHaveLength(10);
    // b10 wurde zuletzt beendet und verdrängt die anderen Bücher mit einem Leser
    expect(top[9].olid).toBe("OLb10W");
  });

  it("liefert eine leere Liste, wenn noch niemand ein Buch gelesen hat", async () => {
    prismaMock.libraryEntry.groupBy.mockResolvedValueOnce([]);
    expect(await getTopBooks()).toEqual([]);
    expect(prismaMock.book.findMany).not.toHaveBeenCalled();
  });
});

const voted = (olid: string, title: string, votes: number, lastVoteAt: string): VotedBook => ({
  olid,
  title,
  authors: [],
  coverId: null,
  votes,
  lastVoteAt: new Date(lastVoteAt),
});

describe("Buch des Monats – Monat, Rangliste und Gleichstand (ID-27)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    prismaMock.bookVote.groupBy.mockReset();
    prismaMock.bookVote.findUnique.mockReset();
    prismaMock.bookVote.count.mockReset();
    prismaMock.book.findMany.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("bestimmt den Abstimmungsmonat in der Zeitzone Europe/Istanbul", () => {
    vi.setSystemTime(new Date("2026-12-12T11:00:00Z"));
    expect(currentMonthKey()).toBe("2026-12");

    // 30.11. 20:59 UTC = 23:59 Uhr in Istanbul → noch November
    vi.setSystemTime(new Date("2026-11-30T20:59:59Z"));
    expect(currentMonthKey()).toBe("2026-11");
    // 30.11. 21:00 UTC = 1.12. 00:00 Uhr in Istanbul → schon Dezember
    vi.setSystemTime(new Date("2026-11-30T21:00:00Z"));
    expect(currentMonthKey()).toBe("2026-12");

    // Jahreswechsel: 31.12. 21:30 UTC = 1.1.2027 00:30 Uhr in Istanbul
    vi.setSystemTime(new Date("2026-12-31T21:30:00Z"));
    expect(currentMonthKey()).toBe("2027-01");
  });

  it("berechnet Vormonat, Monatsnamen und Abstimmungsende", () => {
    expect(previousMonthKey("2026-12")).toBe("2026-11");
    expect(previousMonthKey("2027-01")).toBe("2026-12");
    expect(previousMonthKey("2026-10")).toBe("2026-09");
    expect(formatMonth("2026-12")).toBe("Dezember 2026");
    expect(formatMonth("2027-03")).toBe("März 2027");
    expect(lastDayOfMonth("2026-12")).toBe(31);
    expect(lastDayOfMonth("2028-02")).toBe(29);
    expect(lastDayOfMonth("2026-11")).toBe(30);
  });

  it("sortiert nach Stimmen; bei Gleichstand gewinnt, wer die Stimmenzahl zuerst erreicht hat", () => {
    const ranked = rankVotes([
      voted("OL1W", "Später", 3, "2026-12-10T12:00:00Z"),
      voted("OL2W", "Spitze", 5, "2026-12-11T12:00:00Z"),
      voted("OL3W", "Früher", 3, "2026-12-05T12:00:00Z"),
      voted("OL4W", "Zeitgleich B", 1, "2026-12-01T12:00:00Z"),
      voted("OL5W", "Zeitgleich A", 1, "2026-12-01T12:00:00Z"),
    ]);
    expect(ranked.map((b) => b.title)).toEqual(["Spitze", "Früher", "Später", "Zeitgleich A", "Zeitgleich B"]);
  });

  it("baut die Live-Rangliste aus den Stimmen des Monats (letzte gültige Stimme = max(updatedAt))", async () => {
    prismaMock.bookVote.groupBy.mockResolvedValueOnce([
      { bookId: "b1", _count: { _all: 2 }, _max: { updatedAt: new Date("2026-12-09T10:00:00Z") } },
      { bookId: "b2", _count: { _all: 2 }, _max: { updatedAt: new Date("2026-12-03T10:00:00Z") } },
      { bookId: "b3", _count: { _all: 1 }, _max: { updatedAt: new Date("2026-12-01T10:00:00Z") } },
    ]);
    prismaMock.book.findMany.mockResolvedValueOnce([
      { id: "b1", olid: "OL1W", title: "Momo", authors: [], coverId: null },
      { id: "b2", olid: "OL2W", title: "Dune", authors: [], coverId: 7 },
      { id: "b3", olid: "OL3W", title: "Emil", authors: [], coverId: null },
    ]);

    const ranking = await getMonthRanking("2026-12");

    expect(prismaMock.bookVote.groupBy.mock.calls[0][0]).toMatchObject({
      by: ["bookId"],
      where: { month: "2026-12" },
      _max: { updatedAt: true },
    });
    expect(ranking.map((b) => [b.title, b.votes])).toEqual([
      ["Dune", 2],
      ["Momo", 2],
      ["Emil", 1],
    ]);
  });

  it("liefert ohne Stimmen eine leere Rangliste und keinen Sieger", async () => {
    prismaMock.bookVote.groupBy.mockResolvedValue([]);
    expect(await getMonthRanking("2026-12")).toEqual([]);
    expect(await getMonthWinner("2026-11")).toBeNull();
    expect(prismaMock.book.findMany).not.toHaveBeenCalled();
  });

  it("ermittelt den Sieger des Vormonats gecacht", async () => {
    prismaMock.bookVote.groupBy.mockResolvedValueOnce([
      { bookId: "b1", _count: { _all: 4 }, _max: { updatedAt: new Date("2026-11-20T10:00:00Z") } },
    ]);
    prismaMock.book.findMany.mockResolvedValueOnce([
      { id: "b1", olid: "OL1W", title: "Momo", authors: ["Michael Ende"], coverId: null },
    ]);

    const winner = await getMonthWinner("2026-11");

    expect(cacheLifeMock).toHaveBeenCalledWith("hours");
    expect(winner).toMatchObject({ olid: "OL1W", title: "Momo", votes: 4 });
  });

  it("liest die eigene Stimme und die Stimmen eines Buches im Monat", async () => {
    prismaMock.bookVote.findUnique.mockResolvedValueOnce({ book: { olid: "OL1W", title: "Momo" } });
    expect(await getUserVote("user_1", "2026-12")).toEqual({ olid: "OL1W", title: "Momo" });
    expect(prismaMock.bookVote.findUnique.mock.calls[0][0].where).toEqual({
      userId_month: { userId: "user_1", month: "2026-12" },
    });

    prismaMock.bookVote.findUnique.mockResolvedValueOnce(null);
    expect(await getUserVote("user_1", "2026-12")).toBeNull();

    prismaMock.bookVote.count.mockResolvedValueOnce(3);
    expect(await countVotes("OL1W", "2026-12")).toBe(3);
    expect(prismaMock.bookVote.count).toHaveBeenCalledWith({ where: { month: "2026-12", book: { olid: "OL1W" } } });
  });
});
