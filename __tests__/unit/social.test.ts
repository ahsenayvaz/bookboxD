import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  follow: {
    count: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  libraryEntry: {
    findMany: vi.fn(),
  },
  review: {
    findMany: vi.fn(),
  },
  $queryRaw: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: prismaMock,
}));

import {
  type Activity,
  getFollowCounts,
  getFollowing,
  getFollowingActivity,
  getSimilarReaders,
  isFollowing,
  mergeActivity,
  toSimilarReader,
} from "@/lib/social";

const user = { username: "leser_2", avatarUrl: null };
const book = { olid: "OL1W", title: "Momo", authors: ["Michael Ende"], coverId: null };

// Den zusammengesetzten SQL-Text eines $queryRaw-Aufrufs (Tagged Template) auslesen
function rawQuery(call: unknown[]) {
  const [strings, ...values] = call as [TemplateStringsArray, ...unknown[]];
  return { sql: strings.join("?"), values };
}

describe("Lesegemeinschaft: Folgen und Aktivitäten (ID-16)", () => {
  beforeEach(() => {
    for (const model of [prismaMock.follow, prismaMock.libraryEntry, prismaMock.review]) {
      for (const fn of Object.values(model)) fn.mockReset();
    }
    prismaMock.$queryRaw.mockReset();
  });

  it("zählt Follower und gefolgte Profile getrennt", async () => {
    prismaMock.follow.count.mockResolvedValueOnce(7).mockResolvedValueOnce(3);

    expect(await getFollowCounts("user_1")).toEqual({ followers: 7, following: 3 });
    expect(prismaMock.follow.count).toHaveBeenNthCalledWith(1, { where: { followingId: "user_1" } });
    expect(prismaMock.follow.count).toHaveBeenNthCalledWith(2, { where: { followerId: "user_1" } });
  });

  it("erkennt bestehende Verbindungen und fragt beim eigenen Profil gar nicht erst", async () => {
    prismaMock.follow.findUnique.mockResolvedValueOnce({ followerId: "user_1" }).mockResolvedValueOnce(null);

    expect(await isFollowing("user_1", "user_2")).toBe(true);
    expect(await isFollowing("user_1", "user_3")).toBe(false);
    expect(await isFollowing("user_1", "user_1")).toBe(false);
    expect(prismaMock.follow.findUnique).toHaveBeenCalledTimes(2);
    expect(prismaMock.follow.findUnique).toHaveBeenCalledWith({
      where: { followerId_followingId: { followerId: "user_1", followingId: "user_2" } },
      select: { followerId: true },
    });
  });

  it("listet gefolgte Leser mit dem Buch, das sie gerade lesen", async () => {
    prismaMock.follow.findMany.mockResolvedValueOnce([
      { following: { id: "user_2", username: "leser_2", avatarUrl: null, library: [{ book: { olid: "OL1W", title: "Momo" } }] } },
      { following: { id: "user_3", username: "leser_3", avatarUrl: "/api/avatar/user_3?v=1", library: [] } },
    ]);

    const following = await getFollowing("user_1");

    expect(following).toEqual([
      { id: "user_2", username: "leser_2", avatarUrl: null, currentlyReading: { olid: "OL1W", title: "Momo" } },
      { id: "user_3", username: "leser_3", avatarUrl: "/api/avatar/user_3?v=1", currentlyReading: null },
    ]);
    const args = prismaMock.follow.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ followerId: "user_1" });
    expect(args.select.following.select.library.where).toEqual({ status: "READING" });
  });

  it("führt beendete Bücher und Rezensionen zu einem Feed zusammen (neueste zuerst, begrenzt)", () => {
    const items: Activity[] = [
      { kind: "finished", id: "e1", date: new Date("2026-12-01"), user, book, rating: 4 },
      { kind: "review", id: "r1", date: new Date("2026-12-05"), user, book, body: "Toll" },
      { kind: "finished", id: "e2", date: new Date("2026-12-03"), user, book, rating: null },
    ];

    expect(mergeActivity(items).map((a) => a.id)).toEqual(["r1", "e2", "e1"]);
    expect(mergeActivity(items, 2).map((a) => a.id)).toEqual(["r1", "e2"]);
    // Eingabe bleibt unverändert
    expect(items[0].id).toBe("e1");
  });

  it("lädt nur Aktivitäten gefolgter Leser: gelesene Bücher und veröffentlichte Rezensionen", async () => {
    prismaMock.libraryEntry.findMany.mockResolvedValueOnce([
      { id: "e1", finishedAt: new Date("2026-12-02"), rating: 5, user, book },
    ]);
    prismaMock.review.findMany.mockResolvedValueOnce([
      { id: "r1", createdAt: new Date("2026-12-04"), body: "Wunderbar", user, book },
    ]);

    const feed = await getFollowingActivity("user_1", 20);

    expect(feed).toEqual([
      { kind: "review", id: "r1", date: new Date("2026-12-04"), body: "Wunderbar", user, book },
      { kind: "finished", id: "e1", date: new Date("2026-12-02"), rating: 5, user, book },
    ]);

    const followed = { followers: { some: { followerId: "user_1" } } };
    const entryArgs = prismaMock.libraryEntry.findMany.mock.calls[0][0];
    expect(entryArgs.where).toEqual({ status: "READ", finishedAt: { not: null }, user: followed });
    expect(entryArgs.take).toBe(20);
    const reviewArgs = prismaMock.review.findMany.mock.calls[0][0];
    expect(reviewArgs.where).toEqual({ published: true, user: followed });
    expect(reviewArgs.take).toBe(20);
  });
});

describe("Ähnliche Leser über gemeinsam gelesene Bücher (ID-30)", () => {
  beforeEach(() => {
    prismaMock.$queryRaw.mockReset();
  });

  it("wandelt Datenbankzeilen in Vorschläge mit gemeinsamen Titeln um", () => {
    expect(
      toSimilarReader({
        id: "user_2",
        username: "leser_2",
        avatarUrl: null,
        sharedCount: BigInt(4),
        sharedOlids: ["OL1W", "OL2W"],
        sharedTitles: ["Momo", "Krabat"],
      }),
    ).toEqual({
      id: "user_2",
      username: "leser_2",
      avatarUrl: null,
      sharedCount: 4,
      sharedBooks: [
        { olid: "OL1W", title: "Momo" },
        { olid: "OL2W", title: "Krabat" },
      ],
    });

    expect(
      toSimilarReader({ id: "u", username: "u", avatarUrl: null, sharedCount: 1, sharedOlids: null, sharedTitles: null })
        .sharedBooks,
    ).toEqual([]);
  });

  it("ermittelt die Top 5 mit einer einzigen Abfrage – ohne einen selbst und ohne bereits gefolgte Leser", async () => {
    prismaMock.$queryRaw.mockResolvedValueOnce([
      { id: "user_2", username: "leser_2", avatarUrl: null, sharedCount: 3, sharedOlids: ["OL1W"], sharedTitles: ["Momo"] },
    ]);

    const readers = await getSimilarReaders("user_1");

    expect(readers).toEqual([
      { id: "user_2", username: "leser_2", avatarUrl: null, sharedCount: 3, sharedBooks: [{ olid: "OL1W", title: "Momo" }] },
    ]);
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);

    const { sql, values } = rawQuery(prismaMock.$queryRaw.mock.calls[0]);
    // nur Bücher mit Status „Gelesen“ auf beiden Seiten
    expect(sql).toContain(`mine."status" = 'READ'`);
    expect(sql).toContain(`other."status" = 'READ'`);
    // sich selbst ausschließen
    expect(sql).toContain(`other."userId" <> mine."userId"`);
    // bereits gefolgte Leser ausschließen
    expect(sql).toMatch(/NOT EXISTS\s*\(\s*SELECT 1 FROM "Follow"/);
    expect(sql).toContain(`f."followingId" = other."userId"`);
    // nach Anzahl gemeinsamer Bücher sortiert und begrenzt
    expect(sql).toMatch(/ORDER BY "sharedCount" DESC/);
    expect(values).toEqual([3, 3, "user_1", "user_1", 5]);
  });

  it("übergibt eigene Grenzen für Anzahl der Leser und Titel", async () => {
    prismaMock.$queryRaw.mockResolvedValueOnce([]);

    expect(await getSimilarReaders("user_1", 2, 1)).toEqual([]);
    expect(rawQuery(prismaMock.$queryRaw.mock.calls[0]).values).toEqual([1, 1, "user_1", "user_1", 2]);
  });
});
