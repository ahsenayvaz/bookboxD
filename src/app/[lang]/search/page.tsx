import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { BookCover } from "@/components/BookCover";
import { Loading } from "@/components/Loading";
import type { Dictionary, Locale } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { PAGE_SIZE, searchBooks, type SearchType } from "@/lib/openlibrary";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.search.metaTitle };
}

const TYPES: SearchType[] = ["all", "title", "author"];
const MAX_PAGE = 50;

function searchHref(q: string, type: SearchType, page = 1) {
  const params = new URLSearchParams({ q });
  if (type !== "all") params.set("type", type);
  if (page > 1) params.set("page", String(page));
  return `/search?${params}`;
}

export default async function SearchPage({ searchParams }: PageProps<"/[lang]/search">) {
  const [params, { t, locale }] = await Promise.all([searchParams, getI18n()]);
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const type = TYPES.find((value) => value === params.type) ?? "all";
  const page = Math.min(MAX_PAGE, Math.max(1, Number(params.page) || 1));

  return (
    <div className="mx-auto max-w-[880px] px-4 pt-10">
      <div className="text-center motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">{t.search.kicker}</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">
          {t.search.title}
        </h1>
      </div>

      {/* Suchleiste wie eine Schublade im Zettelkatalog */}
      <div className="mt-8 rounded-2xl border border-line bg-walnut/80 p-2 shadow-[inset_0_2px_8px_rgb(0_0_0/0.4),0_20px_40px_-25px_rgb(0_0_0/0.9)]">
        <Form action="/search" role="search" className="flex gap-2">
          <label htmlFor="q" className="sr-only">
            {t.search.inputLabel}
          </label>
          <input
            key={q}
            id="q"
            name="q"
            type="search"
            required
            defaultValue={q}
            placeholder={t.search.placeholder}
            className="h-12 w-full rounded-xl bg-parchment px-4 text-base text-ink [color-scheme:light] shadow-[inset_0_1px_3px_rgb(0_0_0/0.15)] outline-none placeholder:text-ink-soft/50 focus:ring-2 focus:ring-ember/60"
          />
          {type !== "all" && <input type="hidden" name="type" value={type} />}
          <button type="submit" className="btn-primary h-12 shrink-0 rounded-xl px-6">
            {t.search.submit}
          </button>
        </Form>
      </div>

      {/* Reiter wie bei Karteikarten */}
      <nav aria-label={t.search.tabsLabel} className="mt-6 flex gap-1.5 border-b border-line">
        {TYPES.map((value) => {
          const active = value === type;
          return (
            <Link
              key={value}
              href={q ? searchHref(q, value) : `/search?type=${value}`}
              aria-current={active ? "true" : undefined}
              className={`-mb-px rounded-t-lg border border-b-0 px-5 py-2 text-sm font-semibold transition-colors ${
                active
                  ? "border-parchment-deep bg-parchment text-ink"
                  : "border-transparent text-tan hover:bg-walnut hover:text-cream"
              }`}
            >
              {t.search.types[value]}
            </Link>
          );
        })}
      </nav>

      <section aria-live="polite" className="mt-6">
        {q ? (
          // Neuer key je Suche → Ladeanzeige erscheint bei jeder Anfrage
          <Suspense key={`${type}|${q}|${page}`} fallback={<Loading label={t.search.searching} />}>
            <Results q={q} type={type} page={page} t={t} locale={locale} />
          </Suspense>
        ) : (
          <p className="py-14 text-center font-hand text-2xl text-tan">
            {t.search.prompt}
          </p>
        )}
      </section>
    </div>
  );
}

async function Results({
  q,
  type,
  page,
  t,
  locale,
}: {
  q: string;
  type: SearchType;
  page: number;
  t: Dictionary;
  locale: Locale;
}) {
  let result: Awaited<ReturnType<typeof searchBooks>>;
  try {
    result = await searchBooks(q, type, page);
  } catch {
    return (
      <p className="paper p-5 text-center">{t.search.unavailable}</p>
    );
  }

  const { total, books } = result;
  if (books.length === 0) {
    return (
      <p className="py-14 text-center font-hand text-2xl text-tan">{t.search.noResults(q)}</p>
    );
  }

  const lastPage = Math.min(MAX_PAGE, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <p className="mb-3 text-sm text-dusk">
        {t.search.resultsFor(total)} {t.common.quoteOpen}
        <span className="text-sand">{q}</span>
        {t.common.quoteClose}
      </p>
      <ul className="space-y-1">
        {books.map((book, i) => (
          <li
            key={book.olid}
            className="motion-safe:animate-fade-up"
            style={{ animationDelay: `${Math.min(i, 10) * 45}ms` }}
          >
            <Link
              href={`/book/${book.olid}`}
              className="group flex gap-5 rounded-xl p-3 transition-colors duration-300 hover:bg-walnut/80"
            >
              <div className="w-[68px] shrink-0">
                <BookCover coverId={book.coverId} title={book.title} size="M" sizes="68px" locale={locale} />
              </div>
              <div className="min-w-0 self-center">
                <h2 className="font-serif text-xl leading-snug font-semibold text-cream transition-colors group-hover:text-ember">
                  {book.title}
                </h2>
                {book.authors.length > 0 && <p className="mt-1 text-sand">
                    {t.common.by} {book.authors.join(", ")}
                  </p>}
                <p className="mt-1 text-xs text-dusk">
                  {[book.publishedYear, book.pageCount && t.common.pages(book.pageCount)].filter(Boolean).join(" · ")}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      {lastPage > 1 && (
        <nav aria-label={t.search.pagination} className="mt-8 flex items-center justify-between">
          {page > 1 ? (
            <Link href={searchHref(q, type, page - 1)} className="btn-ghost">
              {t.search.previous}
            </Link>
          ) : (
            <span />
          )}
          <span className="font-hand text-xl text-tan">
            {t.search.pageOf(page, lastPage)}
          </span>
          {page < lastPage ? (
            <Link href={searchHref(q, type, page + 1)} className="btn-ghost">
              {t.search.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
