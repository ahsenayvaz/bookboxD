import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { BookCover } from "@/components/BookCover";
import { ProgressForm } from "@/components/ProgressForm";
import { ReviewForm } from "@/components/ReviewForm";
import { StarRating } from "@/components/StarRating";
import { Stars } from "@/components/Stars";
import { StatusButtons } from "@/components/StatusButtons";
import { VoteButton } from "@/components/VoteButton";
import { type Dictionary, formatDate, formatMonthKey, formatNumber, type Locale } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { countVotes, currentMonthKey, getUserVote } from "@/lib/community";
import { getCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { getBook } from "@/lib/openlibrary";

export async function generateMetadata({ params }: PageProps<"/[lang]/book/[id]">): Promise<Metadata> {
  const { t } = await getI18n();
  const book = await getBook((await params).id).catch(() => null);
  if (!book) return { title: t.book.metaFallback };
  return {
    title: book.authors[0] ? t.book.metaTitle(book.title, book.authors[0]) : book.title,
    description: book.description?.slice(0, 160),
  };
}

export default async function BookPage({ params }: PageProps<"/[lang]/book/[id]">) {
  const [{ id }, { t, locale }] = await Promise.all([params, getI18n()]);
  const i18n = { t, locale };
  const book = await getBook(id);
  if (!book) notFound();

  const paragraphs = book.description?.split(/\n\s*\n/).filter(Boolean) ?? [];

  return (
    <div className="relative">
      {/* Unscharfes Cover als warmer Hintergrund */}
      {book.coverId && (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-[77px] h-[520px] overflow-hidden">
          <Image
            src={`https://covers.openlibrary.org/b/id/${book.coverId}-M.jpg`}
            alt=""
            fill
            sizes="200px"
            className="scale-125 object-cover opacity-25 blur-3xl sepia"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-cocoa/20 via-cocoa/70 to-cocoa" />
        </div>
      )}

      <div className="relative mx-auto grid max-w-[1040px] gap-10 px-4 pt-10 md:grid-cols-[220px_1fr] lg:grid-cols-[220px_1fr_250px]">
        <div className="mx-auto w-44 motion-safe:animate-fade-up md:mx-0 md:w-full">
          <BookCover
            coverId={book.coverId}
            title={book.title}
            sizes="(min-width: 768px) 220px, 176px"
            priority
            locale={locale}
            className="shadow-[0_30px_50px_-20px_rgb(0_0_0/0.9),0_0_60px_-20px_rgb(240_160_75/0.35)]"
          />
        </div>

        <section className="min-w-0 motion-safe:animate-fade-up" style={{ animationDelay: "100ms" }}>
          <h1 className="font-serif text-[2.2rem] leading-tight font-semibold text-cream [font-variation-settings:'SOFT'_100,'opsz'_96] sm:text-[2.8rem]">
            {book.title}
          </h1>
          <p className="mt-2 text-lg text-sand">
            {book.authors.length > 0 && (
              <>
                {t.common.by} <span className="font-semibold text-cream">{book.authors.join(", ")}</span>
              </>
            )}
            {book.publishedYear && <span className="ml-2 font-hand text-xl text-tan">({book.publishedYear})</span>}
          </p>

          <div className="mt-7 space-y-4 text-[16px] leading-[1.75] text-sand">
            {paragraphs.length > 0 ? (
              paragraphs.map((p, i) => (
                <p
                  key={i}
                  className={
                    i === 0
                      ? "first-letter:float-left first-letter:mt-1 first-letter:mr-2 first-letter:font-serif first-letter:text-[3.4rem] first-letter:leading-[0.8] first-letter:font-semibold first-letter:text-ember"
                      : undefined
                  }
                >
                  {p}
                </p>
              ))
            ) : (
              <p className="font-hand text-xl text-tan">{t.book.noDescription}</p>
            )}
          </div>

          {/* Details wie auf einer Bibliothekskarte */}
          <dl className="paper mt-10 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 p-6 text-sm">
            <dt className="font-serif text-ink-soft italic">{t.book.pageCount}</dt>
            <dd className="border-b border-dotted border-ink/25 text-right text-ink">
              {book.pageCount ? t.common.pages(book.pageCount) : "–"}
            </dd>
            <dt className="font-serif text-ink-soft italic">{t.book.firstPublished}</dt>
            <dd className="border-b border-dotted border-ink/25 text-right text-ink">{book.publishedYear ?? "–"}</dd>
            <dt className="font-serif text-ink-soft italic">{t.book.source}</dt>
            <dd className="border-b border-dotted border-ink/25 text-right">
              <a
                href={`https://openlibrary.org/works/${book.olid}`}
                target="_blank"
                rel="noreferrer"
                className="text-terracotta-deep hover:underline"
              >
                {t.book.openLibrary}
              </a>
            </dd>
          </dl>

          {book.subjects.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2">
              {book.subjects.map((s) => (
                <li key={s} className="rounded-full border border-line bg-walnut/70 px-3 py-1 text-xs text-tan">
                  {s}
                </li>
              ))}
            </ul>
          )}

          <Suspense fallback={null}>
            <OwnReview olid={book.olid} {...i18n} />
          </Suspense>

          <h2 className="ornament-heading mt-14">{t.book.reviews}</h2>
          <Suspense fallback={<p className="text-dusk">{t.book.reviewsLoading}</p>}>
            <Reviews olid={book.olid} {...i18n} />
          </Suspense>
        </section>

        <aside
          className="space-y-6 motion-safe:animate-fade-up md:col-start-2 lg:col-start-3 lg:row-start-1"
          style={{ animationDelay: "200ms" }}
        >
          <div className="paper overflow-hidden">
            <Suspense fallback={<div className="h-[92px]" />}>
              <LibraryPanel olid={book.olid} {...i18n} />
            </Suspense>
          </div>
          <div className="rounded-xl border border-line bg-walnut/60 p-5">
            <h2 className="font-serif text-lg font-semibold text-cream italic">{t.book.ratings}</h2>
            <Suspense fallback={<div className="h-12" />}>
              <CommunityRating olid={book.olid} {...i18n} />
            </Suspense>
          </div>
          <div className="rounded-xl border border-line bg-walnut/60 p-5">
            <h2 className="font-serif text-lg font-semibold text-cream italic">
              <Link href="/buch-des-monats" className="hover:text-ember">
                {t.book.bookOfTheMonth}
              </Link>
            </h2>
            <Suspense fallback={<div className="h-[92px]" />}>
              <MonthVote olid={book.olid} title={book.title} {...i18n} />
            </Suspense>
          </div>
        </aside>
      </div>
    </div>
  );
}

type I18nProps = { t: Dictionary; locale: Locale };

async function LibraryPanel({ olid, t, locale }: { olid: string } & I18nProps) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="p-5 text-center">
        <p className="font-hand text-xl text-terracotta-deep">{t.book.likeIt}</p>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">{t.book.loginPrompt}</p>
        <Link href="/login" className="btn-primary mt-4 w-full">
          {t.common.login}
        </Link>
      </div>
    );
  }

  const entry = await prisma.libraryEntry.findFirst({
    where: { userId: user.id, book: { olid } },
    select: { status: true, currentPage: true, rating: true, finishedAt: true, book: { select: { pageCount: true } } },
  });

  return (
    <>
      <StatusButtons olid={olid} status={entry?.status ?? null} />
      {entry?.status === "READING" && (
        <div className="border-t border-dashed border-ink/20 p-5">
          <ProgressForm olid={olid} currentPage={entry.currentPage} pageCount={entry.book.pageCount} />
        </div>
      )}
      {entry?.status === "WANT_TO_READ" && (
        <p className="border-t border-dashed border-ink/20 px-5 py-4 text-xs leading-relaxed text-ink-soft">
          {t.book.wantHint}
        </p>
      )}
      {entry?.status === "READ" && (
        <div className="border-t border-dashed border-ink/20 p-5">
          <p className="field-label">{t.book.yourRating}</p>
          <StarRating olid={olid} rating={entry.rating} />
          {entry.finishedAt && (
            <p className="mt-2 text-xs text-ink-soft">
              {t.book.finishedOn(formatDate(entry.finishedAt, locale, { timeZone: "Europe/Istanbul" }))}
            </p>
          )}
        </div>
      )}
    </>
  );
}

// ID-15: eigene Rezension (auch unveröffentlichte Entwürfe) schreiben und verwalten
async function OwnReview({ olid, t }: { olid: string } & I18nProps) {
  const user = await getCurrentUser();
  if (!user) return null;

  const entry = await prisma.libraryEntry.findFirst({
    where: { userId: user.id, book: { olid } },
    select: { status: true, book: { select: { reviews: { where: { userId: user.id }, take: 1 } } } },
  });
  const review = entry?.book.reviews[0] ?? null;

  return (
    <section className="mt-14">
      <h2 className="ornament-heading">{t.book.yourReview}</h2>
      {review || entry?.status === "READ" ? (
        <ReviewForm olid={olid} review={review && { body: review.body, published: review.published, updatedAt: review.updatedAt }} />
      ) : (
        <p className="font-hand text-xl text-tan">{t.book.markReadToReview}</p>
      )}
    </section>
  );
}

async function CommunityRating({ olid, t, locale }: { olid: string } & I18nProps) {
  // Live-Daten aus der Datenbank → erst zur Anfragezeit rendern, nicht prerendern
  await connection();
  const [ratings, readers] = await Promise.all([
    prisma.libraryEntry.aggregate({
      where: { book: { olid }, rating: { not: null } },
      _avg: { rating: true },
      _count: { rating: true },
    }),
    prisma.libraryEntry.count({ where: { book: { olid }, status: "READ" } }),
  ]);
  const average = ratings._avg.rating;

  return (
    <div className="mt-3">
      {average ? (
        <div className="flex items-baseline gap-3">
          <span className="font-serif text-4xl font-semibold text-cream">
            {formatNumber(average, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          </span>
          <Stars value={average} className="text-lg" locale={locale} />
        </div>
      ) : (
        <p className="text-sm text-tan">{t.book.noRatings}</p>
      )}
      <p className="mt-2 text-xs text-dusk">
        {t.book.ratingsSummary(ratings._count.rating, readers)}
      </p>
    </div>
  );
}

// ID-27: Stimme für das Buch des Monats
async function MonthVote({ olid, title, t, locale }: { olid: string; title: string } & I18nProps) {
  // Monat und Stimmen hängen von der Anfragezeit ab
  await connection();
  const month = currentMonthKey();
  const [user, votes] = await Promise.all([getCurrentUser(), countVotes(olid, month)]);
  const vote = user ? await getUserVote(user.id, month) : null;

  return (
    <div className="mt-3">
      <p className="text-xs text-dusk">
        {t.book.votesIn(votes, formatMonthKey(month, locale))}
      </p>
      {user ? (
        <div className="mt-3">
          <VoteButton olid={olid} title={title} votedOlid={vote?.olid ?? null} votedTitle={vote?.title ?? null} />
        </div>
      ) : (
        <p className="mt-3 text-sm text-tan">
          <Link href="/login" className="font-semibold text-ember hover:text-honey">
            {t.book.loginLink}
          </Link>
          {t.book.loginToVote}
        </p>
      )}
    </div>
  );
}

async function Reviews({ olid, t, locale }: { olid: string } & I18nProps) {
  await connection();
  const reviews = await prisma.review.findMany({
    where: { book: { olid }, published: true },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      body: true,
      createdAt: true,
      user: {
        select: {
          username: true,
          avatarUrl: true,
          library: { where: { book: { olid } }, select: { rating: true } },
        },
      },
    },
  });

  if (reviews.length === 0) {
    return (
      <p className="font-hand text-xl text-tan">{t.book.noReviews}</p>
    );
  }

  return (
    <ul className="space-y-4">
      {reviews.map(({ id, body, createdAt, user }) => {
        const rating = user.library[0]?.rating;
        return (
          <li key={id} className="paper flex gap-4 p-5">
            <Link href={`/u/${user.username}`} className="shrink-0">
              <Avatar src={user.avatarUrl} size={40} alt={user.username} />
            </Link>
            <div className="min-w-0">
              <p className="text-xs text-ink-soft">
                <Link href={`/u/${user.username}`} className="font-semibold text-ink hover:text-terracotta-deep">
                  {user.username}
                </Link>
                {rating && <Stars value={rating} className="ml-2 text-xs" locale={locale} />}
                <span className="ml-2">{formatDate(createdAt, locale)}</span>
              </p>
              <p className="mt-2 font-serif leading-relaxed whitespace-pre-line text-ink">{body}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
