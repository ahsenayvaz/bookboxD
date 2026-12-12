import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cacheLifeMock = vi.fn();

vi.mock("next/cache", () => ({
  cacheLife: (...args: unknown[]) => cacheLifeMock(...args),
}));

import { getTeaserFacts, TEASER_TIMEOUT_MS } from "@/lib/openlibrary";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const WORK = {
  title: "Преступление и наказание",
  type: { key: "/type/work" },
  description: { type: "/type/text", value: "Raskolnikov argues with himself." },
  first_sentence: { type: "/type/text", value: "On an exceptionally hot evening early in July a young man came out." },
  subjects: ["Murder", "Guilt", 42],
  subject_places: ["Russia"],
  subject_people: ["Rodion Raskolnikov"],
  subject_times: ["19th century"],
};

const SEARCH = {
  docs: [
    {
      title: "Преступление и наказание",
      author_name: ["Фёдор Достоевский"],
      first_sentence: ["Early one evening, during an exceptional heat wave, a young man walked out."],
      editions: { docs: [{ title: "Crime and Punishment" }] },
    },
  ],
};

describe("Rohdaten für Blind-Date-Teaser (ID-28, NFA-05)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    cacheLifeMock.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function route(work: Response | Error, search: Response | Error) {
    fetchMock.mockImplementation(async (url: string) => {
      const res = String(url).includes("/works/") ? work : search;
      if (res instanceof Error) throw res;
      return res;
    });
  }

  it("lädt Werk und Suche parallel mit kurzem Timeout und cacht Erfolg tagelang", async () => {
    route(jsonResponse(WORK), jsonResponse(SEARCH));
    const facts = await getTeaserFacts("OL166894W");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls).toContain("https://openlibrary.org/works/OL166894W.json");
    const search = new URL(urls.find((u) => u.includes("search.json"))!);
    expect(search.searchParams.get("q")).toBe("key:/works/OL166894W");
    expect(search.searchParams.get("fields")).toContain("first_sentence");
    for (const call of fetchMock.mock.calls) expect(call[1].signal).toBeInstanceOf(AbortSignal);
    expect(TEASER_TIMEOUT_MS).toBeLessThan(5000);

    expect(facts).toEqual({
      titles: ["Преступление и наказание", "Crime and Punishment"],
      authors: ["Фёдор Достоевский"],
      description: "Raskolnikov argues with himself.",
      firstSentences: [
        "On an exceptionally hot evening early in July a young man came out.",
        "Early one evening, during an exceptional heat wave, a young man walked out.",
      ],
      subjects: ["Murder", "Guilt"],
      places: ["Russia"],
      people: ["Rodion Raskolnikov"],
      times: ["19th century"],
    });
    expect(cacheLifeMock).toHaveBeenCalledWith("days");
  });

  it("kommt mit einer Hälfte aus und versucht es dann bald erneut", async () => {
    route(new Error("timeout"), jsonResponse(SEARCH));
    const facts = await getTeaserFacts("OL166894W");
    expect(facts).toMatchObject({ description: null, subjects: [], authors: ["Фёдор Достоевский"] });
    expect(cacheLifeMock).toHaveBeenCalledWith("minutes");

    cacheLifeMock.mockReset();
    route(jsonResponse(WORK), jsonResponse({}, 503));
    expect(await getTeaserFacts("OL166894W")).toMatchObject({ authors: [], description: "Raskolnikov argues with himself." });
    expect(cacheLifeMock).toHaveBeenCalledWith("minutes");
  });

  it("liefert null bei Totalausfall (kurz gecacht), Weiterleitungen und ungültigen IDs", async () => {
    route(new Error("offline"), new Error("offline"));
    expect(await getTeaserFacts("OL166894W")).toBeNull();
    expect(cacheLifeMock).toHaveBeenCalledWith("seconds");

    route(jsonResponse({ type: { key: "/type/redirect" }, location: "/works/OL2W" }), jsonResponse({ docs: [] }));
    expect(await getTeaserFacts("OL1W")).toBeNull();

    fetchMock.mockReset();
    expect(await getTeaserFacts("../../etc")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
