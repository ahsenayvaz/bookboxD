import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, cacheLifeMock, cacheTagMock } = vi.hoisted(() => ({
  prismaMock: {
    libraryEntry: {
      groupBy: vi.fn(),
    },
    book: {
      findMany: vi.fn(),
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

import { TOP_BOOKS_TAG, getTopBooks, rankTopBooks, type TopBook } from "@/lib/community";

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
