import type { Metadata } from "next";
import Link from "next/link";
import { BookCover } from "@/components/BookCover";
import { LibraryControls } from "@/components/LibraryControls";
import { ProgressBar } from "@/components/ProgressBar";
import { ChallengeCard } from "@/components/ReadingHabits";
import { Stars } from "@/components/Stars";
import type { ReadingStatus } from "@/generated/prisma/enums";
import { formatDate } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { getChallenge } from "@/lib/stats";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.library.metaTitle };
}

const FILTERS: (ReadingStatus | "all")[] = ["all", "READING", "READ", "WANT_TO_READ"];

const SORTS = ["updated", "title", "rating"] as const;
type Sort = (typeof SORTS)[number];

const ORDER_BY = {
  updated: [{ updatedAt: "desc" }],
  title: [{ book: { title: "asc" } }],
  rating: [{ rating: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
} as const;

function href(status: string, sort: Sort) {
  const params = new URLSearchParams();
  if (status !== "all") params.set("status", status);
  if (sort !== "updated") params.set("sort", sort);
  const query = params.toString();
  return query ? `/library?${query}` : "/library";
}

// ID-29: Persönliche Bibliothek ansehen und bearbeiten
export default async function LibraryPage({ searchParams }: PageProps<"/[lang]/library">) {
  const [user, params, { t, locale }] = await Promise.all([requireUser(), searchParams, getI18n()]);
  const status = FILTERS.find((value) => value === params.status) ?? "all";
  const sort = SORTS.find((value) => value === params.sort) ?? "updated";

  const [entries, counts, challenge] = await Promise.all([
    prisma.libraryEntry.findMany({
      where: { userId: user.id, ...(status !== "all" && { status }) },
      orderBy: [...ORDER_BY[sort]],
      select: {
        status: true,
        currentPage: true,
        rating: true,
        finishedAt: true,
        updatedAt: true,
        book: { select: { olid: true, title: true, authors: true, coverId: true, pageCount: true } },
      },
    }),
    prisma.libraryEntry.groupBy({ by: ["status"], where: { userId: user.id }, _count: true }),
    getChallenge(user.id),
  ]);

  const countFor = (value: string) =>
    value === "all"
      ? counts.reduce((sum, c) => sum + c._count, 0)
      : (counts.find((c) => c.status === value)?._count ?? 0);

  return (
    <div className="mx-auto max-w-[1040px] px-4 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4 motion-safe:animate-fade-up">
        <div>
          <p className="font-hand text-2xl text-ember">{t.library.kicker}</p>
          <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">
            {t.library.title}
          </h1>
        </div>
        <Link href={`/u/${user.username}`} className="btn-ghost">
          {t.common.toProfile}
        </Link>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <nav aria-label={t.library.listsLabel} className="flex flex-wrap gap-2">
            {FILTERS.map((value) => {
              const active = value === status;
              return (
                <Link
                  key={value}
                  href={href(value, sort)}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-ember/20 text-cream ring-1 ring-ember/60"
                      : "text-sand ring-1 ring-line hover:bg-bark hover:text-cream"
                  }`}
                >
                  {value === "all" ? t.library.all : t.status[value]}
                  <span className="ml-1.5 text-xs font-normal text-tan tabular-nums">{countFor(value)}</span>
                </Link>
              );
            })}
          </nav>

          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-dusk">
            {t.library.sortLabel}
            {SORTS.map((value) => (
              <Link
                key={value}
                href={href(status, value)}
                aria-current={value === sort ? "true" : undefined}
                className={value === sort ? "font-semibold text-ember" : "text-tan hover:text-cream"}
              >
                {t.library.sorts[value]}
              </Link>
            ))}
          </p>

          {entries.length === 0 ? (
            <div className="mt-8">
              <p className="px-3 pb-4 font-hand text-xl text-tan">
                {status === "all" ? t.library.emptyAll : t.library.emptyList}{" "}
                <Link href="/search" className="text-ember hover:text-honey">
                  {t.common.discoverBooks}
                </Link>
              </p>
              <div className="shelf-plank" aria-hidden />
            </div>
          ) : (
            <ul className="mt-6 space-y-3">
              {entries.map(({ book, ...entry }, i) => (
                <li
                  key={book.olid}
                  className="paper flex gap-4 p-4 motion-safe:animate-fade-up"
                  style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
                >
                  <Link href={`/book/${book.olid}`} className="w-16 shrink-0 sm:w-20">
                    <BookCover coverId={book.coverId} title={book.title} size="M" sizes="80px" locale={locale} />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div>
                      <Link
                        href={`/book/${book.olid}`}
                        className="line-clamp-2 font-serif text-lg leading-snug font-semibold text-ink hover:text-terracotta-deep"
                      >
                        {book.title}
                      </Link>
                      {book.authors.length > 0 && (
                        <p className="truncate text-sm text-ink-soft">{book.authors.join(", ")}</p>
                      )}
                    </div>

                    {entry.status === "READING" && (
                      <div className="max-w-xs">
                        {book.pageCount ? (
                          <>
                            <ProgressBar
                              value={entry.currentPage}
                              max={book.pageCount}
                              size="sm"
                              label={t.common.readingProgressOf(book.title)}
                            />
                            <p className="mt-1 text-xs text-ink-soft tabular-nums">
                              {t.library.pageOf(entry.currentPage, book.pageCount)} ·{" "}
                              {Math.round((entry.currentPage / book.pageCount) * 100)} %
                            </p>
                          </>
                        ) : (
                          <p className="text-xs text-ink-soft">{t.library.page(entry.currentPage)}</p>
                        )}
                      </div>
                    )}
                    {entry.status === "READ" && (
                      <p className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                        {entry.rating ? <Stars value={entry.rating} className="text-sm" locale={locale} /> : t.common.notRated}
                        {entry.finishedAt && (
                          <span>
                            {t.library.readOn(formatDate(entry.finishedAt, locale, { timeZone: "Europe/Istanbul" }))}
                          </span>
                        )}
                      </p>
                    )}

                    <div className="mt-auto">
                      <LibraryControls olid={book.olid} title={book.title} status={entry.status} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="motion-safe:animate-fade-up lg:sticky lg:top-6 lg:self-start" style={{ animationDelay: "120ms" }}>
          <ChallengeCard challenge={challenge} isOwn locale={locale} />
        </aside>
      </div>
    </div>
  );
}
