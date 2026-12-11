import { beforeEach, describe, expect, it, vi } from "vitest";

// ID-25: Server Actions lesen die Sprache aus dem Cookie „bbd_locale“ und antworten in dieser Sprache.
const { cookieValue, cookiesMock, requireUserMock, getCurrentUserMock, refreshMock, prismaMock } = vi.hoisted(() => {
  const cookieValue = { current: undefined as string | undefined };
  return {
    cookieValue,
    cookiesMock: vi.fn(async () => ({
      get: (name: string) =>
        name === "bbd_locale" && cookieValue.current !== undefined ? { name, value: cookieValue.current } : undefined,
    })),
    requireUserMock: vi.fn(),
    getCurrentUserMock: vi.fn(),
    refreshMock: vi.fn(),
    prismaMock: {
      readingChallenge: { upsert: vi.fn() },
      user: { findUnique: vi.fn() },
      libraryEntry: { findFirst: vi.fn() },
    },
  };
});

vi.mock("next/headers", () => ({ cookies: () => cookiesMock() }));
vi.mock("next/cache", () => ({ refresh: () => refreshMock(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/dal", () => ({
  requireUser: () => requireUserMock(),
  getCurrentUser: () => getCurrentUserMock(),
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/stats", () => ({ currentYear: () => 2026, today: () => new Date("2026-12-12T00:00:00Z") }));
vi.mock("@/lib/session", () => ({ createSession: vi.fn(), deleteSession: vi.fn() }));
vi.mock("@/lib/openlibrary", () => ({ OLID_PATTERN: /^OL\d+W$/ }));

import { askAssistant } from "@/actions/assistant";
import { login, register } from "@/actions/auth";
import { setChallengeGoal } from "@/actions/challenge";
import { updateProgress } from "@/actions/library";
import { followUser } from "@/actions/social";
import { getActionLocale } from "@/i18n/action";

function form(entries: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

describe("Server Actions auf Englisch (ID-25)", () => {
  beforeEach(() => {
    cookieValue.current = "en";
    cookiesMock.mockClear();
    requireUserMock.mockResolvedValue({ id: "user_1", username: "leser_1" });
    getCurrentUserMock.mockResolvedValue(null);
    prismaMock.readingChallenge.upsert.mockReset();
    prismaMock.user.findUnique.mockReset();
    prismaMock.libraryEntry.findFirst.mockReset();
  });

  it("liest die Sprache aus dem Cookie und fällt bei fehlendem oder unbekanntem Wert auf Deutsch zurück", async () => {
    expect(await getActionLocale()).toBe("en");
    cookieValue.current = "fr";
    expect(await getActionLocale()).toBe("de");
    cookieValue.current = undefined;
    expect(await getActionLocale()).toBe("de");
    cookiesMock.mockRejectedValueOnce(new Error("cookies() außerhalb einer Anfrage"));
    expect(await getActionLocale()).toBe("de");
  });

  it("meldet Erfolg und Validierungsfehler des Leseziels auf Englisch", async () => {
    expect(await setChallengeGoal(undefined, form({ goal: "12" }))).toEqual({
      success: "Reading goal saved.",
      values: { goal: "12" },
    });
    expect((await setChallengeGoal(undefined, form({ goal: "0" })))?.fieldErrors?.goal).toEqual([
      "Your goal should be at least one book.",
    ]);
    expect((await setChallengeGoal(undefined, form({ goal: "501" })))?.fieldErrors?.goal).toEqual([
      "At most 500 books per year.",
    ]);
  });

  it("liefert dieselben Meldungen auf Deutsch, wenn das Cookie fehlt", async () => {
    cookieValue.current = undefined;
    expect(await setChallengeGoal(undefined, form({ goal: "12" }))).toEqual({
      success: "Leseziel gespeichert.",
      values: { goal: "12" },
    });
  });

  it("übersetzt die Validierung bei Registrierung und Anmeldung", async () => {
    const reg = await register(undefined, form({ email: "kaputt", username: "a", password: "kurz" }));
    expect(reg?.fieldErrors).toEqual({
      email: ["Please enter a valid email address."],
      username: ["3–20 characters: letters, numbers and underscores."],
      password: ["The password must be at least 8 characters long."],
      privacy: ["Please confirm the privacy policy."],
    });

    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    expect(await login(undefined, form({ identifier: "niemand", password: "falsch123" }))).toEqual({
      error: "The login details are invalid.",
      values: { identifier: "niemand" },
    });
  });

  it("formatiert Zahlen in Meldungen nach englischer Schreibweise", async () => {
    prismaMock.libraryEntry.findFirst.mockResolvedValueOnce({
      id: "e1",
      bookId: "b1",
      status: "READING",
      currentPage: 0,
      book: { pageCount: 1200 },
    });
    const state = await updateProgress("OL1W", undefined, form({ page: "1500" }));
    expect(state?.fieldErrors?.page).toEqual(["The book only has 1,200 pages."]);
  });

  it("übersetzt Fehler beim Folgen und beim Assistenten", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    expect(await followUser("gibt_es_nicht")).toEqual({ error: "This reader does not exist (anymore)." });

    expect(await askAssistant([{ role: "user", content: "Hallo" }])).toEqual({
      error: "Please log in to use the assistant.",
    });
  });
});
