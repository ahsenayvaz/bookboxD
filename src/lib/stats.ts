import "server-only";
import { prisma } from "./db";

const DAY_MS = 86_400_000;

export function todayKey() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
}

export function today() {
  return new Date(`${todayKey()}T00:00:00Z`);
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export function currentStreak(days: string[]) {
  const set = new Set(days);
  let cursor = today();
  if (!set.has(dayKey(cursor))) cursor = new Date(cursor.getTime() - DAY_MS);

  let streak = 0;
  while (set.has(dayKey(cursor))) {
    streak++;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }
  return streak;
}

export function longestStreak(days: string[]) {
  const sorted = [...new Set(days)].sort();
  let longest = 0;
  let run = 0;
  let previous: number | undefined;
  for (const day of sorted) {
    const time = Date.parse(`${day}T00:00:00Z`);
    run = previous !== undefined && time - previous === DAY_MS ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = time;
  }
  return longest;
}

async function getReadingDays(userId: string) {
  const rows = await prisma.readingLog.groupBy({
    by: ["date"],
    where: { userId, pagesRead: { gt: 0 } },
  });
  return rows.map((r) => dayKey(r.date));
}

export type StreakInfo = {
  current: number;
  longest: number;
  readToday: boolean;
  week: { day: string; read: boolean }[];
};

export async function getStreakInfo(userId: string): Promise<StreakInfo> {
  const days = await getReadingDays(userId);
  const set = new Set(days);
  const now = today().getTime();
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = dayKey(new Date(now - (6 - i) * DAY_MS));
    return { day, read: set.has(day) };
  });

  return {
    current: currentStreak(days),
    longest: longestStreak(days),
    readToday: set.has(todayKey()),
    week,
  };
}

export async function getProfileStats(userId: string) {
  const startOfYear = new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));

  const [byStatus, readThisYear, reviews, streak] = await Promise.all([
    prisma.libraryEntry.groupBy({ by: ["status"], where: { userId }, _count: true }),
    prisma.libraryEntry.count({ where: { userId, status: "READ", updatedAt: { gte: startOfYear } } }),
    prisma.review.count({ where: { userId, published: true } }),
    getStreakInfo(userId),
  ]);

  const count = (status: string) => byStatus.find((s) => s.status === status)?._count ?? 0;

  return {
    read: count("READ"),
    reading: count("READING"),
    wantToRead: count("WANT_TO_READ"),
    readThisYear,
    reviews,
    streak,
  };
}
