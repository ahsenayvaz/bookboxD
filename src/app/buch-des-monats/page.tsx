import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BookCover } from "@/components/BookCover";
import { VoteButton } from "@/components/VoteButton";
import {
  currentMonthKey,
  formatMonth,
  getMonthRanking,
  getMonthWinner,
  getUserVote,
  lastDayOfMonth,
  previousMonthKey,
} from "@/lib/community";
import { getCurrentUser } from "@/lib/dal";

export const metadata: Metadata = {
  title: "Buch des Monats",
  description: "Stimme jeden Monat für dein Lieblingsbuch ab und sieh, welches Buch die Community gewählt hat.",
};

// ID-27: Buch des Monats – Abstimmung des laufenden Monats und Sieger des Vormonats
export default function BookOfTheMonthPage() {
  return (
    <div className="mx-auto max-w-[760px] px-4 pt-10">
      <div className="motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">Die Community wählt</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">
          Buch des Monats
        </h1>
        <p className="mt-3 max-w-xl leading-relaxed text-sand">
          Jede Leserin und jeder Leser hat pro Monat eine Stimme. Du kannst sie jederzeit auf ein anderes Buch
          verschieben oder zurückziehen – abstimmen kannst du auf jeder Buchseite oder direkt hier in der Rangliste.
        </p>
      </div>

      <Suspense fallback={<MonthSkeleton />}>
        <MonthContent />
      </Suspense>

      <p className="mt-10 border-t border-line pt-4 text-xs leading-relaxed text-dusk">
        <span className="font-semibold text-tan">Gleichstand?</span> Haben mehrere Bücher gleich viele Stimmen, gewinnt
        das Buch, das diese Stimmenzahl zuerst erreicht hat – also dessen letzte Stimme am frühesten abgegeben wurde.
        Eine verschobene Stimme zählt ab dem Zeitpunkt des Verschiebens. Gezählt wird nach türkischer Zeit
        (Europe/Istanbul).
      </p>
    </div>
  );
}

async function MonthContent() {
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

  return (
    <>
      <section aria-labelledby="winner" className="mt-10">
        <h2 id="winner" className="ornament-heading">
          Gewinner im {formatMonth(previous)}
        </h2>
        {winner ? (
          <Link
            href={`/book/${winner.olid}`}
            className="paper group flex items-center gap-5 p-5 transition-transform duration-500 motion-safe:hover:-translate-y-1"
          >
            <BookCover coverId={winner.coverId} title={winner.title} size="M" sizes="96px" className="w-24 shrink-0" />
            <div className="min-w-0">
              <p className="font-hand text-xl text-terracotta-deep">Buch des Monats</p>
              <p className="font-serif text-2xl leading-tight font-semibold text-ink group-hover:text-terracotta-deep">
                {winner.title}
              </p>
              {winner.authors.length > 0 && <p className="mt-1 text-ink-soft">{winner.authors.join(", ")}</p>}
              <p className="mt-2 text-sm text-ink-soft">
                mit {winner.votes} {winner.votes === 1 ? "Stimme" : "Stimmen"}
              </p>
            </div>
          </Link>
        ) : (
          <p className="font-hand text-xl text-tan">Im {formatMonth(previous)} wurde noch nicht abgestimmt.</p>
        )}
      </section>

      <section aria-labelledby="ranking" className="mt-12">
        <h2 id="ranking" className="ornament-heading">
          Abstimmung im {formatMonth(month)}
        </h2>
        <p className="-mt-2 mb-5 text-sm text-tan">
          Läuft bis zum {lastDayOfMonth(month)}. {formatMonth(month)}, 23:59 Uhr.{" "}
          {user ? (
            vote ? (
              <>
                Deine Stimme liegt bei{" "}
                <Link href={`/book/${vote.olid}`} className="font-semibold text-ember hover:text-honey">
                  „{vote.title}“
                </Link>
                .
              </>
            ) : (
              "Du hast in diesem Monat noch nicht abgestimmt."
            )
          ) : (
            <>
              <Link href="/login" className="font-semibold text-ember hover:text-honey">
                Melde dich an
              </Link>
              , um mitzustimmen.
            </>
          )}
        </p>

        {ranking.length === 0 ? (
          <div className="paper p-8 text-center">
            <p className="font-hand text-2xl text-terracotta-deep">Noch keine Stimmen in diesem Monat</p>
            <p className="mx-auto mt-2 max-w-md leading-relaxed text-ink-soft">
              Such dir ein Buch aus, das du allen ans Herz legen möchtest, und gib ihm auf seiner Seite deine Stimme.
            </p>
            <Link href="/search" className="btn-primary mt-5">
              Buch suchen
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
                <span className="sr-only">Platz {i + 1}:</span>
                <Link href={`/book/${book.olid}`} className="w-12 shrink-0">
                  <BookCover coverId={book.coverId} title={book.title} size="M" sizes="48px" />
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
                      {book.votes} {book.votes === 1 ? "Stimme" : "Stimmen"}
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
