import "server-only";
import { cacheLife } from "next/cache";
import type { TeaserFacts } from "./teaser";

// Externer Buchdienst: Open Library (https://openlibrary.org/developers/api) – kostenlos, ohne API-Key
const BASE = "https://openlibrary.org";
const HEADERS = { "User-Agent": "BookBoxD/0.1 (https://github.com/ahsenayvaz/bookboxD)" };
// NFA-05: Suchanfragen an den externen Dienst sollen nach spätestens 5 s beantwortet sein
const TIMEOUT_MS = 5000;

export const PAGE_SIZE = 20;
export const OLID_PATTERN = /^OL\d+W$/;

export type SearchType = "all" | "title" | "author";

export type BookSummary = {
  olid: string;
  title: string;
  authors: string[];
  coverId: number | null;
  publishedYear: number | null;
  pageCount: number | null;
};

export type BookDetails = BookSummary & {
  description: string | null;
  subjects: string[];
};

type SearchDoc = {
  key: string;
  title: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  number_of_pages_median?: number;
};

const SEARCH_FIELDS = "key,title,author_name,cover_i,first_publish_year,number_of_pages_median";

async function olFetch(path: string, timeoutMs = TIMEOUT_MS) {
  return fetch(`${BASE}${path}`, { headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) });
}

function toSummary(doc: SearchDoc): BookSummary {
  return {
    olid: doc.key.replace("/works/", ""),
    title: doc.title,
    // Open Library liefert Autoren teils doppelt (z. B. mehrere Ausgaben)
    authors: [...new Set(doc.author_name ?? [])].slice(0, 3),
    coverId: doc.cover_i ?? null,
    publishedYear: doc.first_publish_year ?? null,
    pageCount: doc.number_of_pages_median ?? null,
  };
}

export async function searchBooks(query: string, type: SearchType, page: number) {
  "use cache";
  cacheLife("hours");

  const params = new URLSearchParams({
    fields: SEARCH_FIELDS,
    limit: String(PAGE_SIZE),
    page: String(page),
  });
  params.set(type === "all" ? "q" : type, query);

  const res = await olFetch(`/search.json?${params}`);
  if (!res.ok) throw new Error(`Open Library search failed: ${res.status}`);
  const data: { numFound: number; docs: SearchDoc[] } = await res.json();

  return { total: data.numFound, books: data.docs.map(toSummary) };
}

type WorkJson = {
  title: string;
  type?: { key: string };
  location?: string;
  description?: string | { value: string };
  subjects?: string[];
  covers?: number[];
};

function cleanDescription(raw: WorkJson["description"]) {
  const text = typeof raw === "string" ? raw : raw?.value;
  if (!text) return null;
  return (
    text
      // Quellenangaben & Linklisten am Ende abschneiden
      .split(/\r?\n\s*-{3,}/)[0]
      .replace(/\(\[source\]\[\d+\]\)/gi, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^\[\d+\]:.*$/gm, "")
      .trim() || null
  );
}

// Höchstens so vielen Open-Library-Weiterleitungen folgen (Schutz vor zyklischen Verweisen, Befund D-01)
const MAX_REDIRECTS = 2;

export async function getBook(olid: string, redirects = 0): Promise<BookDetails | null> {
  "use cache";
  cacheLife("days");

  if (!OLID_PATTERN.test(olid)) return null;

  const searchParams = new URLSearchParams({ q: `key:/works/${olid}`, fields: SEARCH_FIELDS, limit: "1" });
  const [workRes, searchRes] = await Promise.all([
    olFetch(`/works/${olid}.json`),
    olFetch(`/search.json?${searchParams}`),
  ]);
  if (workRes.status === 404) return null;
  if (!workRes.ok) throw new Error(`Open Library work failed: ${workRes.status}`);

  const work: WorkJson = await workRes.json();
  // Zusammengeführte Werke verweisen auf eine neue ID
  if (work.type?.key === "/type/redirect" && work.location) {
    if (redirects >= MAX_REDIRECTS) return null;
    return getBook(work.location.replace("/works/", ""), redirects + 1);
  }

  const doc: SearchDoc | undefined = searchRes.ok ? (await searchRes.json()).docs?.[0] : undefined;
  const summary = toSummary(doc ?? { key: olid, title: work.title });

  return {
    ...summary,
    title: work.title ?? summary.title,
    coverId: summary.coverId ?? work.covers?.find((id) => id > 0) ?? null,
    description: cleanDescription(work.description),
    subjects: (work.subjects ?? []).filter((s) => s.length <= 32 && !s.includes(":")).slice(0, 8),
  };
}

export async function getTrendingBooks(): Promise<BookSummary[]> {
  "use cache";

  try {
    // Der Trending-Endpunkt ist langsamer als die Suche, daher mehr Zeit
    const res = await olFetch(`/trending/weekly.json?limit=24`, 10_000);
    if (!res.ok) throw new Error(`Open Library trending failed: ${res.status}`);
    const data: { works: SearchDoc[] } = await res.json();
    cacheLife("hours");
    return data.works.filter((w) => w.cover_i).slice(0, 12).map(toSummary);
  } catch {
    // Fehlschlag nur kurz cachen, damit die Regale bald wieder gefüllt werden
    cacheLife("seconds");
    return [];
  }
}

// ───────────── Blind Date (ID-28): Rohdaten für den Teaser ─────────────

/** Kürzer als die allgemeine Grenze: Teaser sind Beiwerk und sollen das Blind Date nie lange aufhalten */
export const TEASER_TIMEOUT_MS = 4000;

type TeaserWorkJson = {
  title?: string;
  type?: { key: string };
  description?: string | { value: string };
  first_sentence?: string | { value: string };
  subjects?: string[];
  subject_places?: string[];
  subject_people?: string[];
  subject_times?: string[];
};

type TeaserSearchDoc = {
  title?: string;
  author_name?: string[];
  first_sentence?: string[];
  editions?: { docs?: { title?: string }[] };
};

const textValue = (v: string | { value: string } | undefined) => (typeof v === "string" ? v : v?.value) ?? null;
const strings = (v: unknown, max: number) =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && s.length > 0).slice(0, max) : [];

/**
 * Beschreibung, erste Sätze, Themen, Orte, Figuren und Zeiten eines Werks – Grundlage für lib/teaser.ts.
 * Zwei Anfragen parallel (Werk + Suche, letztere liefert erste Sätze aller Ausgaben und Autorennamen),
 * jede mit eigenem Timeout. Fällt eine aus, reicht die andere; Erfolg wird tagelang gecacht, Teil- oder
 * Totalausfälle nur kurz.
 */
export async function getTeaserFacts(olid: string): Promise<TeaserFacts | null> {
  "use cache";

  if (!OLID_PATTERN.test(olid)) {
    cacheLife("days");
    return null;
  }

  const params = new URLSearchParams({
    q: `key:/works/${olid}`,
    fields: "title,author_name,first_sentence,editions,editions.title",
    lang: "en",
    limit: "1",
  });
  const [workResult, searchResult] = await Promise.allSettled([
    olFetch(`/works/${olid}.json`, TEASER_TIMEOUT_MS).then(async (res) => {
      if (!res.ok) throw new Error(`Open Library work failed: ${res.status}`);
      return (await res.json()) as TeaserWorkJson;
    }),
    olFetch(`/search.json?${params}`, TEASER_TIMEOUT_MS).then(async (res) => {
      if (!res.ok) throw new Error(`Open Library search failed: ${res.status}`);
      return ((await res.json()) as { docs?: TeaserSearchDoc[] }).docs?.[0];
    }),
  ]);

  const work = workResult.status === "fulfilled" && workResult.value.type?.key !== "/type/redirect" ? workResult.value : null;
  const doc = searchResult.status === "fulfilled" ? searchResult.value : undefined;
  if (!work && !doc) {
    cacheLife("seconds");
    return null;
  }
  // Nur eine Hälfte da → bald noch einmal versuchen
  if (work && searchResult.status === "fulfilled") cacheLife("days");
  else cacheLife("minutes");

  const workSentence = textValue(work?.first_sentence);
  return {
    titles: [...new Set([work?.title, doc?.title, doc?.editions?.docs?.[0]?.title].filter((t): t is string => Boolean(t)))],
    authors: strings(doc?.author_name, 5),
    description: textValue(work?.description),
    firstSentences: [...(workSentence ? [workSentence] : []), ...strings(doc?.first_sentence, 12)],
    subjects: strings(work?.subjects, 60),
    places: strings(work?.subject_places, 10),
    people: strings(work?.subject_people, 10),
    times: strings(work?.subject_times, 5),
  };
}

// ───────────── Entdecken (ID-24, ID-28): Bücher zu einem Thema ─────────────

type SubjectWork = {
  key: string;
  title: string;
  authors?: { name: string }[];
  cover_id?: number | null;
  first_publish_year?: number | null;
};

/** Open-Library-Themen werden als Kleinbuchstaben mit Unterstrichen adressiert („Science fiction“ → „science_fiction“) */
export function subjectSlug(subject: string) {
  return subject
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "");
}

export async function getSubjectBooks(subject: string, limit = 24): Promise<BookSummary[]> {
  "use cache";

  const slug = subjectSlug(subject);
  if (!slug) {
    cacheLife("days");
    return [];
  }

  try {
    // Der Themen-Endpunkt ist ähnlich langsam wie „Trending“, daher mehr Zeit
    const params = new URLSearchParams({ limit: String(Math.min(Math.max(limit, 1), 50)) });
    const res = await olFetch(`/subjects/${encodeURIComponent(slug)}.json?${params}`, 10_000);
    if (!res.ok) throw new Error(`Open Library subject failed: ${res.status}`);
    const data: { works?: SubjectWork[] } = await res.json();
    cacheLife("hours");
    return (data.works ?? [])
      .filter((w) => w.cover_id && OLID_PATTERN.test(w.key.replace("/works/", "")))
      .map((w) =>
        toSummary({
          key: w.key,
          title: w.title,
          author_name: w.authors?.map((a) => a.name),
          cover_i: w.cover_id ?? undefined,
          first_publish_year: w.first_publish_year ?? undefined,
        }),
      );
  } catch {
    // Fehlschlag nur kurz cachen (wie bei getTrendingBooks)
    cacheLife("seconds");
    return [];
  }
}
