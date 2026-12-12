import { beforeEach, describe, expect, it, vi } from "vitest";

// ID-28: Teaser für weitere Blind-Date-Runden per Server Action
const { cookieValue, getTeaserFactsMock } = vi.hoisted(() => ({
  cookieValue: { current: undefined as string | undefined },
  getTeaserFactsMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "bbd_locale" && cookieValue.current ? { name, value: cookieValue.current } : undefined),
  }),
}));
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/openlibrary", () => ({
  OLID_PATTERN: /^OL\d+W$/,
  getTeaserFacts: (...args: unknown[]) => getTeaserFactsMock(...args),
}));

import { loadBlindDateTeasers } from "@/actions/discover";
import { de } from "@/i18n/de";
import { getTeasers } from "@/lib/recommendations";

const FACTS = {
  titles: [],
  authors: [],
  description: null,
  firstSentences: [],
  subjects: ["Love -- Fiction", "War"],
  places: ["Vienna"],
  people: [],
  times: [],
};

beforeEach(() => {
  cookieValue.current = undefined;
  getTeaserFactsMock.mockReset().mockResolvedValue(FACTS);
});

describe("Blind-Date-Teaser per Server Action (ID-28)", () => {
  it("liefert Teaser in der Sprache des Cookies", async () => {
    const books = [
      { olid: "OL1W", title: "Buch 1", authors: ["Autorin 1"] },
      { olid: "OL2W", title: "Buch 2", authors: [] },
    ];
    expect(await loadBlindDateTeasers(books)).toEqual({
      OL1W: { text: "Eine Geschichte über Liebe und Krieg, die in Wien spielt.", source: "themes", lang: "de" },
      OL2W: { text: "Eine Geschichte über Liebe und Krieg, die in Wien spielt.", source: "themes", lang: "de" },
    });

    cookieValue.current = "en";
    const en = await loadBlindDateTeasers(books.slice(0, 1));
    expect(en.OL1W).toEqual({ text: "A story of love and war, set in Vienna.", source: "themes", lang: "en" });
    expect(getTeaserFactsMock).toHaveBeenCalledWith("OL1W");
  });

  it("weist ungültige Eingaben ab und lädt nie mehr als ein Paar", async () => {
    expect(await loadBlindDateTeasers("OL1W")).toEqual({});
    expect(await loadBlindDateTeasers([])).toEqual({});
    expect(await loadBlindDateTeasers([{ olid: "../etc", title: "x", authors: [] }])).toEqual({});
    expect(await loadBlindDateTeasers([{ olid: "OL1W", title: "x".repeat(301), authors: [] }])).toEqual({});
    const three = [1, 2, 3].map((n) => ({ olid: `OL${n}W`, title: `Buch ${n}`, authors: [] }));
    expect(await loadBlindDateTeasers(three)).toEqual({});
    expect(getTeaserFactsMock).not.toHaveBeenCalled();
  });

  it("fällt bei Fehlern still auf einen allgemeinen Hinweis zurück", async () => {
    getTeaserFactsMock.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(null);
    const teasers = await getTeasers(
      [
        { olid: "OL1W", title: "Buch 1", authors: [] },
        { olid: "OL2W", title: "Buch 2", authors: [] },
        { olid: "OL3W", title: "Buch 3", authors: [] },
      ],
      "de",
    );
    expect(Object.keys(teasers)).toEqual(["OL1W", "OL2W"]);
    for (const teaser of Object.values(teasers)) {
      expect(teaser.source).toBe("generic");
      expect(de.blindDate.teaserGeneric).toContain(teaser.text);
    }
  });
});
