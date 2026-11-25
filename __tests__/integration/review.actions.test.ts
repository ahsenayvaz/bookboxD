import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUserMock, refreshMock, prismaMock } = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  refreshMock: vi.fn(),
  prismaMock: {
    libraryEntry: {
      findFirst: vi.fn(),
    },
    review: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}));

vi.mock("next/cache", () => ({
  refresh: () => refreshMock(),
}));

vi.mock("@/lib/dal", () => ({
  requireUser: () => requireUserMock(),
}));

vi.mock("@/lib/db", () => ({
  prisma: prismaMock,
}));

import { deleteReview, saveReview } from "@/actions/review";

describe("Rezensions-Actions (UC-06)", () => {
  beforeEach(() => {
    requireUserMock.mockResolvedValue({ id: "user_1", username: "leser_1" });
    refreshMock.mockReset();
    prismaMock.libraryEntry.findFirst.mockReset();
    prismaMock.review.findUnique.mockReset();
    prismaMock.review.upsert.mockReset();
    prismaMock.review.deleteMany.mockReset();
  });

  it("veröffentlicht eine gültige Rezension für ein gelesenes Buch", async () => {
    prismaMock.libraryEntry.findFirst.mockResolvedValueOnce({ bookId: "book_1", status: "READ" });
    prismaMock.review.findUnique.mockResolvedValueOnce(null);

    const fd = new FormData();
    fd.set("body", "  Ein großartiges Buch!  ");
    fd.set("published", "on");

    const state = await saveReview("OL100W", undefined, fd);
    expect(state?.success).toBe("Rezension veröffentlicht.");
    expect(prismaMock.review.upsert).toHaveBeenCalledWith({
      where: { userId_bookId: { userId: "user_1", bookId: "book_1" } },
      create: { userId: "user_1", bookId: "book_1", body: "Ein großartiges Buch!", published: true },
      update: { body: "Ein großartiges Buch!", published: true },
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("speichert eine unveröffentlichte Rezension als privaten Entwurf", async () => {
    prismaMock.libraryEntry.findFirst.mockResolvedValueOnce({ bookId: "book_1", status: "READ" });
    prismaMock.review.findUnique.mockResolvedValueOnce(null);

    const fd = new FormData();
    fd.set("body", "Erste Notizen...");

    const state = await saveReview("OL100W", undefined, fd);
    expect(state?.success).toContain("Entwurf gespeichert");
    expect(prismaMock.review.upsert.mock.calls[0][0].create.published).toBe(false);
  });

  it("weist leere und über 5000 Zeichen lange Rezensionen ab", async () => {
    const emptyFd = new FormData();
    emptyFd.set("body", "   ");
    expect((await saveReview("OL100W", undefined, emptyFd))?.fieldErrors?.body?.[0]).toContain("nicht leer");

    const longFd = new FormData();
    longFd.set("body", "x".repeat(5001));
    expect((await saveReview("OL100W", undefined, longFd))?.fieldErrors?.body?.[0]).toContain("5.000 Zeichen");
  });

  it("verhindert neue Rezensionen für nicht gelesene Bücher, erlaubt aber Bearbeiten bestehender Rezensionen", async () => {
    prismaMock.libraryEntry.findFirst.mockResolvedValueOnce({ bookId: "book_1", status: "READING" });
    prismaMock.review.findUnique.mockResolvedValueOnce(null);

    const fd = new FormData();
    fd.set("body", "Noch nicht fertig");
    fd.set("published", "on");

    const blocked = await saveReview("OL100W", undefined, fd);
    expect(blocked?.error).toContain("Gelesen");
    expect(prismaMock.review.upsert).not.toHaveBeenCalled();

    // Bestehende Rezension darf weiter bearbeitet werden
    prismaMock.libraryEntry.findFirst.mockResolvedValueOnce({ bookId: "book_1", status: "READING" });
    prismaMock.review.findUnique.mockResolvedValueOnce({ id: "rev_1" });
    const updated = await saveReview("OL100W", undefined, fd);
    expect(updated?.success).toBe("Rezension veröffentlicht.");
  });

  it("löscht die Rezension des angemeldeten Nutzers", async () => {
    await deleteReview("OL100W");
    expect(prismaMock.review.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user_1", book: { olid: "OL100W" } },
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
