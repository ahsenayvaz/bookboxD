import "server-only";
import { prisma } from "./db";

// ID-16 / ID-30: Lesegemeinschaft – Folgen, Aktivitäten und ähnliche Leser

/** Höchstzahl an Einträgen im Aktivitäts-Feed auf /leser */
export const ACTIVITY_LIMIT = 20;
/** Anzahl vorgeschlagener ähnlicher Leser */
export const SIMILAR_READERS_LIMIT = 5;
/** Anzahl gemeinsamer Titel, die pro ähnlichem Leser angezeigt werden */
export const SHARED_TITLES_LIMIT = 3;

// Bedingung „wird von userId gefolgt“ für Abfragen über die User-Relation
const followedBy = (userId: string) => ({ followers: { some: { followerId: userId } } });

export async function getFollowCounts(userId: string) {
  const [followers, following] = await Promise.all([
    prisma.follow.count({ where: { followingId: userId } }),
    prisma.follow.count({ where: { followerId: userId } }),
  ]);
  return { followers, following };
}

export async function isFollowing(followerId: string, followingId: string) {
  if (followerId === followingId) return false;
  const follow = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId, followingId } },
    select: { followerId: true },
  });
  return follow !== null;
}

// Profile, denen der Nutzer folgt – neueste Verbindung zuerst, inkl. des Buches, das gerade gelesen wird
export async function getFollowing(userId: string) {
  const rows = await prisma.follow.findMany({
    where: { followerId: userId },
    orderBy: { createdAt: "desc" },
    select: {
      following: {
        select: {
          id: true,
          username: true,
          avatarUrl: true,
          library: {
            where: { status: "READING" },
            orderBy: { updatedAt: "desc" },
            take: 1,
            select: { book: { select: { olid: true, title: true } } },
          },
        },
      },
    },
  });

  return rows.map(({ following: { library, ...user } }) => ({
    ...user,
    currentlyReading: library[0]?.book ?? null,
  }));
}
export type FollowedReader = Awaited<ReturnType<typeof getFollowing>>[number];

type ActivityUser = { username: string; avatarUrl: string | null };
type ActivityBook = { olid: string; title: string; authors: string[]; coverId: number | null };

export type Activity =
  | { kind: "finished"; id: string; date: Date; user: ActivityUser; book: ActivityBook; rating: number | null }
  | { kind: "review"; id: string; date: Date; user: ActivityUser; book: ActivityBook; body: string };

// Zwei nach Datum sortierte Listen zu einem Feed zusammenführen (neueste zuerst)
export function mergeActivity(items: Activity[], limit = ACTIVITY_LIMIT): Activity[] {
  return [...items].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, limit);
}

const userSelect = { select: { username: true, avatarUrl: true } } as const;
const bookSelect = { select: { olid: true, title: true, authors: true, coverId: true } } as const;

// ID-16: Zuletzt beendete Bücher und veröffentlichte Rezensionen der Leute, denen der Nutzer folgt
export async function getFollowingActivity(userId: string, limit = ACTIVITY_LIMIT): Promise<Activity[]> {
  const [finished, reviews] = await Promise.all([
    prisma.libraryEntry.findMany({
      where: { status: "READ", finishedAt: { not: null }, user: followedBy(userId) },
      orderBy: { finishedAt: "desc" },
      take: limit,
      select: { id: true, finishedAt: true, rating: true, user: userSelect, book: bookSelect },
    }),
    prisma.review.findMany({
      where: { published: true, user: followedBy(userId) },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, createdAt: true, body: true, user: userSelect, book: bookSelect },
    }),
  ]);

  return mergeActivity(
    [
      ...finished.map(
        ({ id, finishedAt, rating, user, book }): Activity => ({
          kind: "finished",
          id,
          date: finishedAt!,
          rating,
          user,
          book,
        }),
      ),
      ...reviews.map(
        ({ id, createdAt, body, user, book }): Activity => ({ kind: "review", id, date: createdAt, body, user, book }),
      ),
    ],
    limit,
  );
}

type SimilarReaderRow = {
  id: string;
  username: string;
  avatarUrl: string | null;
  sharedCount: number | bigint;
  sharedOlids: string[] | null;
  sharedTitles: string[] | null;
};

export type SimilarReader = {
  id: string;
  username: string;
  avatarUrl: string | null;
  sharedCount: number;
  sharedBooks: { olid: string; title: string }[];
};

export function toSimilarReader(row: SimilarReaderRow): SimilarReader {
  const olids = row.sharedOlids ?? [];
  const titles = row.sharedTitles ?? [];
  return {
    id: row.id,
    username: row.username,
    avatarUrl: row.avatarUrl,
    sharedCount: Number(row.sharedCount),
    sharedBooks: olids.map((olid, i) => ({ olid, title: titles[i] ?? "" })),
  };
}

// ID-30: Leser mit den meisten gemeinsam gelesenen Büchern (Status „Gelesen“).
// Eine einzige Abfrage: eigene gelesene Bücher → andere Leser derselben Bücher, ohne einen selbst
// und ohne Profile, denen man bereits folgt. Gleichstand wird alphabetisch aufgelöst.
export async function getSimilarReaders(
  userId: string,
  limit = SIMILAR_READERS_LIMIT,
  titles = SHARED_TITLES_LIMIT,
): Promise<SimilarReader[]> {
  const rows = await prisma.$queryRaw<SimilarReaderRow[]>`
    SELECT u."id", u."username", u."avatarUrl",
           COUNT(*)::int AS "sharedCount",
           (ARRAY_AGG(b."olid" ORDER BY b."title", b."id"))[1:${titles}::int] AS "sharedOlids",
           (ARRAY_AGG(b."title" ORDER BY b."title", b."id"))[1:${titles}::int] AS "sharedTitles"
    FROM "LibraryEntry" mine
    JOIN "LibraryEntry" other
      ON other."bookId" = mine."bookId"
     AND other."status" = 'READ'
     AND other."userId" <> mine."userId"
    JOIN "User" u ON u."id" = other."userId"
    JOIN "Book" b ON b."id" = mine."bookId"
    WHERE mine."userId" = ${userId}
      AND mine."status" = 'READ'
      AND NOT EXISTS (
        SELECT 1 FROM "Follow" f
        WHERE f."followerId" = ${userId} AND f."followingId" = other."userId"
      )
    GROUP BY u."id", u."username", u."avatarUrl"
    ORDER BY "sharedCount" DESC, u."username" ASC
    LIMIT ${limit}::int
  `;
  return rows.map(toSimilarReader);
}
