import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUserMock, refreshMock, prismaMock } = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  refreshMock: vi.fn(),
  prismaMock: {
    user: {
      findUnique: vi.fn(),
    },
    follow: {
      createMany: vi.fn(),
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

import { followUser, unfollowUser } from "@/actions/social";

describe("Folgen und Entfolgen (ID-16)", () => {
  beforeEach(() => {
    requireUserMock.mockReset().mockResolvedValue({ id: "user_1", username: "leser_1" });
    refreshMock.mockReset();
    prismaMock.user.findUnique.mockReset();
    prismaMock.follow.createMany.mockReset().mockResolvedValue({ count: 1 });
    prismaMock.follow.deleteMany.mockReset().mockResolvedValue({ count: 1 });
  });

  it("folgt einem anderen Leser und aktualisiert die Ansicht", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: "user_2" });

    const result = await followUser("  Leser_2 ");

    expect(result).toEqual({});
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { username: "leser_2" },
      select: { id: true },
    });
    expect(prismaMock.follow.createMany).toHaveBeenCalledWith({
      data: [{ followerId: "user_1", followingId: "user_2" }],
      skipDuplicates: true,
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("ist idempotent: erneutes Folgen erzeugt keinen Fehler und keine doppelte Verbindung", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: "user_2" });
    prismaMock.follow.createMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    expect(await followUser("leser_2")).toEqual({});
    expect(await followUser("leser_2")).toEqual({});
    expect(prismaMock.follow.createMany).toHaveBeenCalledTimes(2);
    for (const [args] of prismaMock.follow.createMany.mock.calls) {
      expect(args.skipDuplicates).toBe(true);
    }
  });

  it("verhindert, dass man sich selbst folgt", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: "user_1" });

    const result = await followUser("leser_1");

    expect(result.error).toBe("Du kannst dir nicht selbst folgen.");
    expect(prismaMock.follow.createMany).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("meldet unbekannte oder leere Benutzernamen, ohne die Datenbank zu verändern", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(null);

    expect((await followUser("gibt_es_nicht")).error).toContain("gibt es nicht");
    expect((await followUser("   ")).error).toContain("gibt es nicht");
    expect((await unfollowUser(undefined as unknown as string)).error).toContain("gibt es nicht");

    // Leere bzw. ungültige Eingaben werden gar nicht erst nachgeschlagen
    expect(prismaMock.user.findUnique).toHaveBeenCalledTimes(1);
    expect(prismaMock.follow.createMany).not.toHaveBeenCalled();
    expect(prismaMock.follow.deleteMany).not.toHaveBeenCalled();
  });

  it("entfolgt einem Leser – auch mehrfach ohne Fehler", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: "user_2" });
    prismaMock.follow.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    expect(await unfollowUser("leser_2")).toEqual({});
    expect(await unfollowUser("leser_2")).toEqual({});
    expect(prismaMock.follow.deleteMany).toHaveBeenCalledWith({
      where: { followerId: "user_1", followingId: "user_2" },
    });
    expect(refreshMock).toHaveBeenCalledTimes(2);
  });

  it("leitet nicht angemeldete Besucher zu /login weiter", async () => {
    const redirectError = new Error("NEXT_REDIRECT:/login");
    requireUserMock.mockRejectedValue(redirectError);

    await expect(followUser("leser_2")).rejects.toBe(redirectError);
    await expect(unfollowUser("leser_2")).rejects.toBe(redirectError);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.follow.createMany).not.toHaveBeenCalled();
    expect(prismaMock.follow.deleteMany).not.toHaveBeenCalled();
  });
});
