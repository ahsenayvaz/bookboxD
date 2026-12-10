import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUserMock, getBookMock, refreshMock, redirectMock, prismaMock } = vi.hoisted(() => {
  class RedirectError extends Error {
    constructor(public destination: string) {
      super(`NEXT_REDIRECT:${destination}`);
    }
  }
  return {
    getCurrentUserMock: vi.fn(),
    getBookMock: vi.fn(),
    refreshMock: vi.fn(),
    redirectMock: vi.fn((dest: string) => {
      throw new RedirectError(dest);
    }),
    prismaMock: {
      book: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
      bookVote: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
        deleteMany: vi.fn(),
      },
    },
  };
});

vi.mock("next/cache", () => ({
  refresh: () => refreshMock(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (dest: string) => redirectMock(dest),
}));

vi.mock("@/lib/dal", () => ({
  getCurrentUser: () => getCurrentUserMock(),
}));

vi.mock("@/lib/db", () => ({
  prisma: prismaMock,
}));

vi.mock("@/lib/openlibrary", () => ({
  OLID_PATTERN: /^OL\d+W$/,
  getBook: (...args: unknown[]) => getBookMock(...args),
}));

import { voteForBook, withdrawVote } from "@/actions/community";

const MOCK_USER = { id: "user_1", username: "leser_1" };
const DUNE = { id: "book_1", olid: "OL100W", title: "Dune" };
const MOMO = { id: "book_2", olid: "OL200W", title: "Momo" };
const VOTE_KEY = { userId_month: { userId: "user_1", month: "2026-12" } };

describe("Buch des Monats – Abstimmungs-Actions (ID-27)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 12.12.2026, 14:00 Uhr in Istanbul
    vi.setSystemTime(new Date("2026-12-12T11:00:00Z"));
    getCurrentUserMock.mockReset().mockResolvedValue(MOCK_USER);
    getBookMock.mockReset();
    refreshMock.mockReset();
    redirectMock.mockClear();
    prismaMock.book.findUnique.mockReset().mockResolvedValue(DUNE);
    prismaMock.book.upsert.mockReset();
    prismaMock.bookVote.findUnique.mockReset().mockResolvedValue(null);
    prismaMock.bookVote.upsert.mockReset();
    prismaMock.bookVote.deleteMany.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("voteForBook", () => {
    it("leitet nicht angemeldete Nutzer zu /login weiter", async () => {
      getCurrentUserMock.mockResolvedValueOnce(null);
      await expect(voteForBook("OL100W")).rejects.toThrow("NEXT_REDIRECT:/login");
      expect(prismaMock.bookVote.upsert).not.toHaveBeenCalled();
    });

    it("weist ungültige Open-Library-IDs ab, ohne Open Library oder die Datenbank zu fragen", async () => {
      for (const olid of ["", "OL100M", "../etc/passwd", 42 as never]) {
        expect(await voteForBook(olid)).toEqual({ error: "Dieses Buch konnten wir nicht finden." });
      }
      expect(prismaMock.book.findUnique).not.toHaveBeenCalled();
      expect(getBookMock).not.toHaveBeenCalled();
      expect(prismaMock.bookVote.upsert).not.toHaveBeenCalled();
    });

    it("meldet einen Fehler, wenn das Buch bei Open Library nicht existiert", async () => {
      prismaMock.book.findUnique.mockResolvedValueOnce(null);
      getBookMock.mockResolvedValueOnce(null);
      expect(await voteForBook("OL999W")).toEqual({ error: "Dieses Buch konnten wir nicht finden." });
      expect(prismaMock.bookVote.upsert).not.toHaveBeenCalled();
    });

    it("speichert die erste Stimme des Monats und legt das Buch bei Bedarf lokal an", async () => {
      prismaMock.book.findUnique.mockResolvedValueOnce(null);
      getBookMock.mockResolvedValueOnce({
        olid: "OL100W",
        title: "Dune",
        authors: ["Frank Herbert"],
        coverId: 1,
        pageCount: 600,
        publishedYear: 1965,
      });
      prismaMock.book.upsert.mockResolvedValueOnce(DUNE);

      const result = await voteForBook("OL100W");

      expect(prismaMock.book.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { olid: "OL100W" }, create: expect.objectContaining({ title: "Dune" }) }),
      );
      expect(prismaMock.bookVote.upsert).toHaveBeenCalledWith({
        where: VOTE_KEY,
        create: { userId: "user_1", bookId: "book_1", month: "2026-12" },
        update: { bookId: "book_1" },
      });
      expect(result.success).toContain("„Dune“ ist gezählt");
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });

    it("verschiebt eine bestehende Stimme auf ein anderes Buch", async () => {
      prismaMock.book.findUnique.mockResolvedValueOnce(MOMO);
      prismaMock.bookVote.findUnique.mockResolvedValueOnce({ bookId: "book_1" });

      const result = await voteForBook("OL200W");

      expect(prismaMock.bookVote.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: VOTE_KEY, update: { bookId: "book_2" } }),
      );
      expect(result.success).toBe("Deine Stimme ist zu „Momo“ umgezogen.");
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });

    it("speichert eine erneute Stimme für dasselbe Buch nicht noch einmal (Zeitpunkt bleibt für den Gleichstand)", async () => {
      prismaMock.bookVote.findUnique.mockResolvedValueOnce({ bookId: "book_1" });

      const result = await voteForBook("OL100W");

      expect(prismaMock.bookVote.upsert).not.toHaveBeenCalled();
      expect(result.success).toContain("bereits gezählt");
    });

    it("zählt die Stimme kurz nach Mitternacht in Istanbul schon für den neuen Monat", async () => {
      // 30.11.2026, 21:30 UTC = 1.12.2026, 00:30 Uhr in Istanbul
      vi.setSystemTime(new Date("2026-11-30T21:30:00Z"));
      await voteForBook("OL100W");
      expect(prismaMock.bookVote.upsert.mock.calls[0][0].create.month).toBe("2026-12");
    });
  });

  describe("withdrawVote", () => {
    it("leitet nicht angemeldete Nutzer zu /login weiter", async () => {
      getCurrentUserMock.mockResolvedValueOnce(null);
      await expect(withdrawVote()).rejects.toThrow("NEXT_REDIRECT:/login");
      expect(prismaMock.bookVote.deleteMany).not.toHaveBeenCalled();
    });

    it("zieht die Stimme des laufenden Monats zurück", async () => {
      prismaMock.bookVote.deleteMany.mockResolvedValueOnce({ count: 1 });

      const result = await withdrawVote();

      expect(prismaMock.bookVote.deleteMany).toHaveBeenCalledWith({ where: { userId: "user_1", month: "2026-12" } });
      expect(result).toEqual({ success: "Deine Stimme wurde zurückgezogen." });
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });

    it("meldet einen Hinweis, wenn es keine Stimme zum Zurückziehen gibt", async () => {
      prismaMock.bookVote.deleteMany.mockResolvedValueOnce({ count: 0 });

      expect(await withdrawVote()).toEqual({ error: "Du hast in diesem Monat noch nicht abgestimmt." });
      expect(refreshMock).not.toHaveBeenCalled();
    });
  });
});
