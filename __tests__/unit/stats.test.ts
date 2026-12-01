import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  readingLog: {
    groupBy: vi.fn(),
  },
  libraryEntry: {
    count: vi.fn(),
    groupBy: vi.fn(),
  },
  readingChallenge: {
    findUnique: vi.fn(),
  },
  review: {
    count: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: prismaMock,
}));

import {
  countBooksRead,
  currentStreak,
  currentYear,
  getChallenge,
  getProfileStats,
  getStreakInfo,
  longestStreak,
  today,
  todayKey,
  yearRange,
} from "@/lib/stats";

describe("Lesestatistiken, Streak und Challenge (UC-02, UC-05)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 2026-11-20 21:30 UTC -> in Europe/Istanbul (UTC+3) bereits 2026-11-21 00:30
    vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("berechnet todayKey, today und currentYear in der Zeitzone Europe/Istanbul", () => {
    expect(todayKey()).toBe("2026-11-20");
    expect(today().toISOString()).toBe("2026-11-20T00:00:00.000Z");
    expect(currentYear()).toBe(2026);

    // 22:00 UTC am 20.11. entspricht 01:00 Uhr am 21.11. in Istanbul (UTC+3)
    vi.setSystemTime(new Date("2026-11-20T22:00:00Z"));
    expect(todayKey()).toBe("2026-11-21");
  });

  it("berechnet Jahresgrenzen für Europe/Istanbul korrekt", () => {
    const range = yearRange(2026);
    expect(range.gte.toISOString()).toBe("2025-12-31T21:00:00.000Z");
    expect(range.lt.toISOString()).toBe("2026-12-31T21:00:00.000Z");
  });

  describe("currentStreak", () => {
    it("zählt aufeinanderfolgende Lesetage inklusive heute", () => {
      expect(currentStreak(["2026-11-18", "2026-11-19", "2026-11-20"])).toBe(3);
    });

    it("hält den Streak aktiv, wenn gestern gelesen wurde und heute noch läuft", () => {
      expect(currentStreak(["2026-11-17", "2026-11-18", "2026-11-19"])).toBe(3);
    });

    it("gibt 0 zurück, wenn weder heute noch gestern gelesen wurde", () => {
      expect(currentStreak(["2026-11-15", "2026-11-18"])).toBe(0);
      expect(currentStreak([])).toBe(0);
    });

    it("ignoriert doppelte Tage", () => {
      expect(currentStreak(["2026-11-19", "2026-11-20", "2026-11-20"])).toBe(2);
    });
  });

  describe("longestStreak", () => {
    it("ermittelt die längste historische Serie unabhängig von der Reihenfolge", () => {
      expect(longestStreak([])).toBe(0);
      expect(
        longestStreak([
          "2026-05-03",
          "2026-05-01",
          "2026-05-02",
          "2026-05-04",
          "2026-11-19",
          "2026-11-20",
        ]),
      ).toBe(4);
    });
  });

  it("liefert getStreakInfo inklusive 7-Tage-Wochenübersicht", async () => {
    prismaMock.readingLog.groupBy.mockResolvedValue([
      { date: new Date("2026-11-10T00:00:00Z") },
      { date: new Date("2026-11-11T00:00:00Z") },
      { date: new Date("2026-11-12T00:00:00Z") },
      { date: new Date("2026-11-19T00:00:00Z") },
      { date: new Date("2026-11-20T00:00:00Z") },
    ]);

    const info = await getStreakInfo("user_1");
    expect(info.current).toBe(2);
    expect(info.longest).toBe(3);
    expect(info.readToday).toBe(true);
    expect(info.week).toHaveLength(7);
    expect(info.week[0]).toEqual({ day: "2026-11-14", read: false });
    expect(info.week[5]).toEqual({ day: "2026-11-19", read: true });
    expect(info.week[6]).toEqual({ day: "2026-11-20", read: true });
  });

  it("berechnet getChallenge mit und ohne festgelegtes Leseziel", async () => {
    prismaMock.readingChallenge.findUnique.mockResolvedValueOnce({ goal: 24 });
    prismaMock.libraryEntry.count.mockResolvedValueOnce(18);

    const withGoal = await getChallenge("user_1", 2026);
    expect(withGoal.year).toBe(2026);
    expect(withGoal.goal).toBe(24);
    expect(withGoal.read).toBe(18);
    expect(withGoal.expected).toBeGreaterThanOrEqual(20);
    expect(withGoal.expected).toBeLessThanOrEqual(22);

    prismaMock.readingChallenge.findUnique.mockResolvedValueOnce(null);
    prismaMock.libraryEntry.count.mockResolvedValueOnce(5);

    const withoutGoal = await getChallenge("user_1", 2026);
    expect(withoutGoal).toEqual({ year: 2026, goal: null, read: 5, expected: 0 });
  });

  it("zählt gelesene Bücher im Jahr und aggregiert Profilstatistiken", async () => {
    prismaMock.libraryEntry.count.mockResolvedValue(4);
    expect(await countBooksRead("user_1", 2026)).toBe(4);

    prismaMock.libraryEntry.groupBy.mockResolvedValue([
      { status: "READ", _count: 7 },
      { status: "READING", _count: 2 },
    ]);
    prismaMock.libraryEntry.count.mockResolvedValue(4);
    prismaMock.review.count.mockResolvedValue(3);
    prismaMock.readingLog.groupBy.mockResolvedValue([{ date: new Date("2026-11-20T00:00:00Z") }]);

    const stats = await getProfileStats("user_1");
    expect(stats).toMatchObject({
      read: 7,
      reading: 2,
      wantToRead: 0,
      readThisYear: 4,
      reviews: 3,
      streak: { current: 1, longest: 1, readToday: true },
    });
  });
});
