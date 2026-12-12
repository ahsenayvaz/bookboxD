import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BookCover } from "@/components/BookCover";
import { VoteButton } from "@/components/VoteButton";
import { type Dictionary, formatMonthKey, type Locale } from "@/i18n";
import { getI18n } from "@/i18n/server";
import {
  currentMonthKey,
  getMonthRanking,
  getMonthWinner,
  getUserVote,
  lastDayOfMonth,
  previousMonthKey,
} from "@/lib/community";
import { getCurrentUser } from "@/lib/dal";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.bookOfTheMonth.metaTitle, description: t.bookOfTheMonth.metaDescription };
}

// ID-27: Buch des Monats – Abstimmung des laufenden Monats und Sieger des Vormonats
export default async function BookOfTheMonthPage() {
  const { t, locale } = await getI18n();

  return (
    <div className="mx-auto max-w-[760px] px-4 pt-10">
      <div className="motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">{t.bookOfTheMonth.kicker}</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">
          {t.bookOfTheMonth.title}
        </h1>
        <p className="mt-3 max-w-xl leading-relaxed text-sand">
          {t.bookOfTheMonth.intro}
        </p>
      </div>

      <Suspense fallback={<MonthSkeleton />}>
        <MonthContent t={t} locale={locale} />
      </Suspense>

      <p className="mt-10 border-t border-line pt-4 text-xs leading-relaxed text-dusk">
        <span className="font-semibold text-tan">{t.bookOfTheMonth.tieTitle}</span> {t.bookOfTheMonth.tieText}
      </p>
    </div>
  );
}

async function MonthContent({ t, locale }: { t: Dictionary; locale: Locale }) {
  // Live-Daten: der Monat und die Stimmen hängen von der Anfragezeit ab
  await connection();
  const month = currentMonthKey();
  const previous = previousMonthKey(month);
  const [user, ranking, winner] = await Promise.all([
    getCurrentUser(),
    getMonthRanking(month),
    getMonthWinner(previous),
  ]);
  const vote = user ? await getUserVote(user.id, month) : null;
  const maxVotes = ranking[0]?.votes ?? 0;
  const formatMonth = (key: string) => formatMonthKey(key, locale);

  return (
    <>
      <section aria-labelledby="winner" className="mt-10">
        <h2 id="winner" className="ornament-heading">
          {t.bookOfTheMonth.winnerIn(formatMonth(previous))}
        </h2>
        {winner ? (
          <Link
            href={`/book/${winner.olid}`}
            className="paper group flex items-center gap-5 p-5 transition-transform duration-500 motion-safe:hover:-translate-y-1"
          >
            <BookCover
              coverId={winner.coverId}
              title={winner.title}
              size="M"
              sizes="96px"
              className="w-24 shrink-0"
              locale={locale}
            />
            <div className="min-w-0">
              <p className="font-hand text-xl text-terracotta-deep">{t.bookOfTheMonth.label}</p>
              <p className="font-serif text-2xl leading-tight font-semibold text-ink group-hover:text-terracotta-deep">
                {winner.title}
              </p>
              {winner.authors.length > 0 && <p className="mt-1 text-ink-soft">{winner.authors.join(", ")}</p>}
              <p className="mt-2 text-sm text-ink-soft">
                {t.bookOfTheMonth.withVotes(winner.votes)}
              </p>
            </div>
          </Link>
        ) : (
          <p className="font-hand text-xl text-tan">{t.bookOfTheMonth.noVotesIn(formatMonth(previous))}</p>
        )}
      </section>

      <section aria-labelledby="ranking" className="mt-12">
        <h2 id="ranking" className="ornament-heading">
          {t.bookOfTheMonth.votingIn(formatMonth(month))}
        </h2>
        <p className="-mt-2 mb-5 text-sm text-tan">
          {t.bookOfTheMonth.runsUntil(lastDayOfMonth(month), formatMonth(month))}{" "}
          {user ? (
            vote ? (
              <>
                {t.bookOfTheMonth.yourVoteAt}{" "}
                <Link href={`/book/${vote.olid}`} className="font-semibold text-ember hover:text-honey">
                  {t.common.quoteOpen}
                  {vote.title}
                  {t.common.quoteClose}
                </Link>
                .
              </>
            ) : (
              t.bookOfTheMonth.notVoted
            )
          ) : (
            <>
              <Link href="/login" className="font-semibold text-ember hover:text-honey">
                {t.bookOfTheMonth.loginLink}
              </Link>
              {t.bookOfTheMonth.loginToVote}
            </>
          )}
        </p>

        {ranking.length === 0 ? (
          <div className="paper p-8 text-center">
            <p className="font-hand text-2xl text-terracotta-deep">{t.bookOfTheMonth.noVotesTitle}</p>
            <p className="mx-auto mt-2 max-w-md leading-relaxed text-ink-soft">
              {t.bookOfTheMonth.noVotesText}
            </p>
            <Link href="/search" className="btn-primary mt-5">
              {t.bookOfTheMonth.searchBook}
            </Link>
          </div>
        ) : (
          <ol className="space-y-3">
            {ranking.map((book, i) => (
              <li
                key={book.olid}
                className="flex items-center gap-4 rounded-xl border border-line bg-walnut/60 p-3 pr-4 motion-safe:animate-fade-up"
                style={{ animationDelay: `${Math.min(i, 9) * 60}ms` }}
              >
                <span
                  aria-hidden
                  className={`w-8 shrink-0 text-center font-serif text-2xl font-semibold tabular-nums ${
                    i === 0 ? "text-ember" : "text-tan"
                  }`}
                >
                  {i + 1}
                </span>
                <span className="sr-only">{t.common.place(i + 1)}</span>
                <Link href={`/book/${book.olid}`} className="w-12 shrink-0">
                  <BookCover coverId={book.coverId} title={book.title} size="M" sizes="48px" locale={locale} />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/book/${book.olid}`}
                    className="block truncate font-serif text-lg font-semibold text-cream hover:text-ember"
                  >
                    {book.title}
                  </Link>
                  {book.authors.length > 0 && (
                    <p className="truncate text-sm text-sand">{book.authors.join(", ")}</p>
                  )}
                  {/* Stimmenbalken relativ zum Spitzenreiter */}
                  <div className="mt-2 flex items-center gap-2">
                    <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-bark">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-terracotta to-ember motion-safe:transition-[width] motion-safe:duration-700"
                        style={{ width: `${Math.round((book.votes / maxVotes) * 100)}%` }}
                      />
                    </div>
                    <span className="shrink-0 text-xs text-tan tabular-nums">
                      {t.bookOfTheMonth.votes(book.votes)}
                    </span>
                  </div>
                </div>
                {user && (
                  <VoteButton
                    olid={book.olid}
                    title={book.title}
                    votedOlid={vote?.olid ?? null}
                    votedTitle={vote?.title ?? null}
                    compact
                  />
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

function MonthSkeleton() {
  return (
    <div className="mt-10 space-y-3" aria-hidden>
      <div className="h-[150px] rounded-xl bg-bark/60 motion-safe:animate-pulse" />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="h-[96px] rounded-xl bg-bark/60 motion-safe:animate-pulse" />
      ))}
    </div>
  );
}
