import "server-only";
import { prisma } from "./db";

const TIME_ZONE = "Europe/Istanbul";
const DAY_MS = 24 * 60 * 60 * 1000;

// Kalendertag (YYYY-MM-DD) in der Zeitzone der Nutzer
export function todayKey() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
}

// Heutiger Kalendertag als Wert für eine `@db.Date`-Spalte
export function today() {
  return new Date(`${todayKey()}T00:00:00Z`);
}

export function currentYear() {
  return Number(todayKey().slice(0, 4));
}

// Jahresgrenzen in der Zeitzone der Nutzer (Istanbul: UTC+3, ohne Sommerzeit)
export function yearRange(year: number) {
  return {
    gte: new Date(`${year}-01-01T00:00:00+03:00`),
    lt: new Date(`${year + 1}-01-01T00:00:00+03:00`),
  };
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

// Aufeinanderfolgende Tage mit Leseeintrag. Der Streak gilt als nicht unterbrochen,
// solange gestern gelesen wurde und der heutige Tag noch läuft.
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

// Längste Serie aufeinanderfolgender Lesetage insgesamt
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

// Lesetage (YYYY-MM-DD) eines Nutzers, an denen mindestens ein Fortschritt eingetragen wurde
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
  /** Die letzten 7 Tage (ältester zuerst) – ob an dem Tag gelesen wurde */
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

// Anzahl der Bücher, die im angegebenen Jahr als „Gelesen“ abgeschlossen wurden
export function countBooksRead(userId: string, year: number) {
  return prisma.libraryEntry.count({
    where: { userId, status: "READ", finishedAt: yearRange(year) },
  });
}

export type ChallengeInfo = {
  year: number;
  goal: number | null;
  read: number;
  /** Bücher, die nach anteiliger Jahreszeit bis heute gelesen sein sollten */
  expected: number;
};

export async function getChallenge(userId: string, year = currentYear()): Promise<ChallengeInfo> {
  const [challenge, read] = await Promise.all([
    prisma.readingChallenge.findUnique({
      where: { userId_year: { userId, year } },
      select: { goal: true },
    }),
    countBooksRead(userId, year),
  ]);

  const { gte, lt } = yearRange(year);
  const elapsed = Math.min(1, Math.max(0, (Date.now() - gte.getTime()) / (lt.getTime() - gte.getTime())));
  const goal = challenge?.goal ?? null;

  return { year, goal, read, expected: goal ? Math.floor(goal * elapsed) : 0 };
}

export async function getProfileStats(userId: string) {
  const [byStatus, readThisYear, reviews, streak] = await Promise.all([
    prisma.libraryEntry.groupBy({ by: ["status"], where: { userId }, _count: true }),
    countBooksRead(userId, currentYear()),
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
