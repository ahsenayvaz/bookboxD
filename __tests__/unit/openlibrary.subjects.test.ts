import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cacheLifeMock = vi.fn();

vi.mock("next/cache", () => ({
  cacheLife: (...args: unknown[]) => cacheLifeMock(...args),
}));

import { getSubjectBooks, subjectSlug } from "@/lib/openlibrary";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Open-Library-Themen für Entdecken (ID-24, ID-28, NFA-05)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    cacheLifeMock.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("wandelt Themennamen in Open-Library-Slugs um", () => {
    expect(subjectSlug("Science fiction")).toBe("science_fiction");
    expect(subjectSlug("  Love -- Fiction ")).toBe("love_fiction");
    expect(subjectSlug("Märchen & Sagen")).toBe("märchen_sagen");
    expect(subjectSlug("--")).toBe("");
  });

  it("lädt Bücher eines Themas, filtert Werke ohne Cover/gültige OLID und begrenzt das Limit", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        name: "Fantasy",
        works: [
          {
            key: "/works/OL1W",
            title: "Der Hobbit",
            authors: [{ name: "J. R. R. Tolkien" }, { name: "J. R. R. Tolkien" }],
            cover_id: 111,
            first_publish_year: 1937,
          },
          { key: "/works/OL2W", title: "Ohne Cover", authors: [], cover_id: null },
          { key: "/books/OL3M", title: "Ausgabe statt Werk", cover_id: 333 },
          { key: "/works/OL4W", title: "Momo", cover_id: 444 },
        ],
      }),
    );

    const books = await getSubjectBooks("Science fiction", 500);
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toBe("https://openlibrary.org/subjects/science_fiction.json?limit=50");
    expect(cacheLifeMock).toHaveBeenCalledWith("hours");
    expect(books).toEqual([
      {
        olid: "OL1W",
        title: "Der Hobbit",
        authors: ["J. R. R. Tolkien"],
        coverId: 111,
        publishedYear: 1937,
        pageCount: null,
      },
      { olid: "OL4W", title: "Momo", authors: [], coverId: 444, publishedYear: null, pageCount: null },
    ]);
  });

  it("liefert bei HTTP-Fehler oder Zeitüberschreitung ein leeres Array mit kurzer Cache-Dauer", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Bad Gateway", { status: 502 }));
    expect(await getSubjectBooks("fantasy")).toEqual([]);
    expect(cacheLifeMock).toHaveBeenLastCalledWith("seconds");

    fetchMock.mockRejectedValueOnce(new Error("The operation was aborted due to timeout"));
    expect(await getSubjectBooks("fantasy")).toEqual([]);
    expect(cacheLifeMock).toHaveBeenLastCalledWith("seconds");
  });

  it("fragt bei leerem Thema nicht beim Buchdienst an", async () => {
    expect(await getSubjectBooks(" :: ")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
