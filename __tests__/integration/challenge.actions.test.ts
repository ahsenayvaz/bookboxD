import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUserMock, refreshMock, prismaMock } = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  refreshMock: vi.fn(),
  prismaMock: {
    readingChallenge: {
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

vi.mock("@/lib/stats", () => ({
  currentYear: () => 2026,
}));

import { removeChallenge, setChallengeGoal } from "@/actions/challenge";

describe("Reading-Challenge-Actions (UC-05)", () => {
  beforeEach(() => {
    requireUserMock.mockResolvedValue({ id: "user_1", username: "leser_1" });
    refreshMock.mockReset();
    prismaMock.readingChallenge.upsert.mockReset();
    prismaMock.readingChallenge.deleteMany.mockReset();
  });

  it("speichert ein gültiges Jahresziel (1–500 Bücher)", async () => {
    const fd = new FormData();
    fd.set("goal", "24");

    const state = await setChallengeGoal(undefined, fd);
    expect(state).toEqual({ success: "Leseziel gespeichert.", values: { goal: "24" } });
    expect(prismaMock.readingChallenge.upsert).toHaveBeenCalledWith({
      where: { userId_year: { userId: "user_1", year: 2026 } },
      create: { userId: "user_1", year: 2026, goal: 24 },
      update: { goal: 24 },
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("weist ungültige Ziele (leer, 0, >500, Kommazahl) ab", async () => {
    for (const bad of ["", "0", "501", "12.5", "abc"]) {
      const fd = new FormData();
      fd.set("goal", bad);
      const state = await setChallengeGoal(undefined, fd);
      expect(state?.fieldErrors?.goal).toBeDefined();
    }
    expect(prismaMock.readingChallenge.upsert).not.toHaveBeenCalled();
  });

  it("entfernt das Leseziel für das laufende Jahr", async () => {
    await removeChallenge();
    expect(prismaMock.readingChallenge.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user_1", year: 2026 },
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
