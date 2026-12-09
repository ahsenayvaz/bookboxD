import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookSummary } from "@/lib/openlibrary";

const { findManyMock, getBookMock, getSubjectBooksMock, getTrendingBooksMock } = vi.hoisted(() => ({
  findManyMock: vi.fn(),
  getBookMock: vi.fn(),
  getSubjectBooksMock: vi.fn(),
  getTrendingBooksMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: { libraryEntry: { findMany: (...args: unknown[]) => findManyMock(...args) } },
}));

vi.mock("@/lib/openlibrary", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/openlibrary")>();
  return {
    subjectSlug: actual.subjectSlug,
    getBook: (...args: unknown[]) => getBookMock(...args),
    getSubjectBooks: (...args: unknown[]) => getSubjectBooksMock(...args),
    getTrendingBooks: () => getTrendingBooksMock(),
  };
});

import {
  getFavoriteSubjects,
  getRecommendations,
  interleave,
  POOL_SIZE,
  SEED_BOOKS,
  splitPool,
} from "@/lib/recommendations";

function book(olid: string): BookSummary {
  return { olid, title: `Buch ${olid}`, authors: [], coverId: 1, publishedYear: null, pageCount: null };
}

function entry(olid: string, status: "READ" | "READING" | "WANT_TO_READ") {
  return { status, book: { olid } };
}

function details(subjects: string[]) {
  return { ...book("X"), description: null, subjects };
}

beforeEach(() => {
  findManyMock.mockReset();
  getBookMock.mockReset();
  getSubjectBooksMock.mockReset();
  getTrendingBooksMock.mockReset().mockResolvedValue([book("OL900W"), book("OL901W")]);
});

describe("Empfehlungen für Entdecken (ID-24, ID-28)", () => {
  it("zeigt Gästen die Trend-Bücher, ohne die Datenbank abzufragen", async () => {
    const recs = await getRecommendations(null);
    expect(recs).toEqual({ books: [book("OL900W"), book("OL901W")], subjects: [], personalized: false });
    expect(findManyMock).not.toHaveBeenCalled();
  });

  it("fällt ohne gelesene Bücher auf Trend-Bücher zurück und blendet Bibliotheksbücher aus", async () => {
    findManyMock.mockResolvedValueOnce([entry("OL900W", "WANT_TO_READ")]);
    const recs = await getRecommendations("u1");
    expect(recs.personalized).toBe(false);
    expect(recs.books.map((b) => b.olid)).toEqual(["OL901W"]);
    expect(getBookMock).not.toHaveBeenCalled();
    expect(findManyMock).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1" } }));
  });

  it("leitet Themen aus gelesenen Büchern ab und schließt alle Bücher der eigenen Bibliothek aus", async () => {
    findManyMock.mockResolvedValueOnce([
      entry("OL1W", "READ"),
      entry("OL2W", "READING"),
      entry("OL3W", "WANT_TO_READ"),
    ]);
    getBookMock.mockImplementation(async (olid: string) =>
      olid === "OL1W" ? details(["Fantasy", "Fiction", "Dragons"]) : details(["Fantasy", "Magic"]),
    );
    getSubjectBooksMock.mockImplementation(async (subject: string) =>
      subject === "Fantasy"
        ? [book("OL3W"), book("OL10W"), book("OL11W")]
        : subject === "Dragons"
          ? [book("OL1W"), book("OL20W"), book("OL10W")]
          : [book("OL30W")],
    );

    const recs = await getRecommendations("u1");

    // Nur READ/READING-Bücher dienen als Geschmacksquelle
    expect(getBookMock.mock.calls.map((c) => c[0])).toEqual(["OL1W", "OL2W"]);
    // „Fiction“ ist zu allgemein; „Fantasy“ kommt in beiden Büchern vor
    expect(recs.subjects).toEqual(["Fantasy", "Dragons", "Magic"]);
    expect(recs.personalized).toBe(true);
    // reihum gemischt, ohne Duplikate und ohne OL1W/OL3W aus der Bibliothek
    expect(recs.books.map((b) => b.olid)).toEqual(["OL30W", "OL10W", "OL20W", "OL11W"]);
    expect(getTrendingBooksMock).not.toHaveBeenCalled();
  });

  it("nutzt höchstens SEED_BOOKS Bücher als Geschmacksquelle", async () => {
    findManyMock.mockResolvedValueOnce(Array.from({ length: 10 }, (_, i) => entry(`OL${i + 1}W`, "READ")));
    getBookMock.mockResolvedValue(details(["Krimi"]));
    getSubjectBooksMock.mockResolvedValue([book("OL99W")]);

    await getRecommendations("u1");
    expect(getBookMock).toHaveBeenCalledTimes(SEED_BOOKS);
  });

  it("fällt auf Trend-Bücher zurück, wenn Themen fehlen oder keine neuen Bücher liefern", async () => {
    findManyMock.mockResolvedValueOnce([entry("OL1W", "READ")]);
    getBookMock.mockResolvedValueOnce(details(["Fiction"]));
    expect((await getRecommendations("u1")).personalized).toBe(false);
    expect(getSubjectBooksMock).not.toHaveBeenCalled();

    findManyMock.mockResolvedValueOnce([entry("OL1W", "READ")]);
    getBookMock.mockResolvedValueOnce(details(["Krimi"]));
    getSubjectBooksMock.mockResolvedValueOnce([book("OL1W")]);
    const recs = await getRecommendations("u1");
    expect(recs.personalized).toBe(false);
    expect(recs.books.map((b) => b.olid)).toEqual(["OL900W", "OL901W"]);
  });

  it("ignoriert Bücher, deren Details nicht geladen werden können", async () => {
    getBookMock
      .mockRejectedValueOnce(new Error("Open Library work failed: 502"))
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(details(["Poesie", "Poesie"]));
    expect(await getFavoriteSubjects(["OL1W", "OL2W", "OL3W"])).toEqual(["Poesie"]);
  });

  it("begrenzt den Pool beim Zusammenführen", () => {
    const many = Array.from({ length: 60 }, (_, i) => book(`OL${i + 1}W`));
    expect(interleave([many], new Set())).toHaveLength(POOL_SIZE);
    expect(interleave([], new Set())).toEqual([]);
  });

  it("teilt den Pool auf Wischstapel und Blind Date auf", () => {
    const pool = Array.from({ length: 12 }, (_, i) => book(`OL${i + 1}W`));
    const { swipe, blindDate } = splitPool(pool);
    expect(swipe).toHaveLength(8);
    expect(blindDate).toHaveLength(4);
    expect(new Set([...swipe, ...blindDate].map((b) => b.olid)).size).toBe(12);

    // Kleine Pools werden geteilt, das Blind Date beginnt am Ende
    const small = splitPool(pool.slice(0, 3));
    expect(small.swipe.map((b) => b.olid)).toEqual(["OL1W", "OL2W", "OL3W"]);
    expect(small.blindDate.map((b) => b.olid)).toEqual(["OL3W", "OL2W", "OL1W"]);
  });
});
