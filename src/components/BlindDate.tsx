"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { setReadingStatus } from "@/actions/library";
import type { Dictionary } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { BookSummary } from "@/lib/openlibrary";
import { BookCover } from "./BookCover";

function pairFor(books: BookSummary[], round: number) {
  const n = books.length;
  if (n < 2) return [];
  const first = (round * 2) % n;
  return [books[first], books[(first + 1) % n]];
}

// Kleiner Hinweis auf dem Packpapier – ohne den Titel zu verraten
function teaser(book: BookSummary, t: Dictionary) {
  if (book.publishedYear && book.publishedYear < 1900) return t.blindDate.teaserClassic;
  if (book.publishedYear) return t.blindDate.teaserYear(book.publishedYear);
  if (book.pageCount) return t.blindDate.teaserPages(book.pageCount);
  return t.blindDate.teaserSurprise;
}

// ID-28: „Blind Date mit einem Buch“ – zwei verdeckte Bücher, die man nacheinander aufdeckt
export function BlindDate({ books, loggedIn }: { books: BookSummary[]; loggedIn: boolean }) {
  // Pool beim ersten Rendern festhalten: „Will lesen“ lädt die Seite neu (refresh) und verkleinert den Pool,
  // die aufgedeckten Karten sollen dabei aber nicht wechseln
  const [pool] = useState(books);
  const [round, setRound] = useState(0);
  const [revealed, setRevealed] = useState<boolean[]>([false, false]);
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const [message, setMessage] = useState("");
  const [, startTransition] = useTransition();
  const titleRefs = useRef<(HTMLHeadingElement | null)[]>([]);
  const { t, locale } = useI18n();

  const pair = pairFor(pool, round);
  if (pair.length === 0) {
    return (
      <p className="paper p-6 text-center text-ink-soft">{t.blindDate.empty}</p>
    );
  }

  function reveal(i: number) {
    setRevealed((r) => r.map((v, j) => v || j === i));
    setMessage(t.blindDate.revealed(i + 1, pair[i].title));
    // Fokus auf den Titel der aufgedeckten Karte, damit Screenreader direkt weiterlesen
    requestAnimationFrame(() => titleRefs.current[i]?.focus());
  }

  function newRound() {
    setRound((r) => r + 1);
    setRevealed([false, false]);
    setMessage(t.blindDate.newRoundMessage);
  }

  function wantToRead(book: BookSummary) {
    setAdded((s) => new Set(s).add(book.olid));
    setMessage(t.swipe.added(book.title));
    startTransition(async () => {
      try {
        await setReadingStatus(book.olid, "WANT_TO_READ");
      } catch {
        setAdded((s) => {
          const next = new Set(s);
          next.delete(book.olid);
          return next;
        });
        setMessage(t.swipe.failed(book.title));
      }
    });
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <ul className="grid w-full max-w-[560px] grid-cols-2 gap-4 sm:gap-8">
        {pair.map((book, i) => {
          const isRevealed = revealed[i];
          const isAdded = added.has(book.olid);
          return (
            <li key={`${round}-${i}`} className="[perspective:1200px]">
              <div
                data-testid={`blind-date-card-${i + 1}`}
                data-revealed={isRevealed}
                className={`relative grid min-h-[340px] [transform-style:preserve-3d] motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.3,0.9,0.3,1)] sm:min-h-[380px] ${
                  isRevealed ? "[transform:rotateY(180deg)]" : ""
                }`}
              >
                {/* Vorderseite: in Packpapier eingeschlagenes Buch */}
                <button
                  type="button"
                  onClick={() => reveal(i)}
                  aria-hidden={isRevealed}
                  inert={isRevealed}
                  className="group relative flex cursor-pointer flex-col overflow-hidden items-center justify-center gap-3 rounded-xl border border-[#a07a50] bg-gradient-to-br from-[#c9a477] to-[#a57f55] p-4 text-center shadow-[0_24px_50px_-24px_rgb(0_0_0/0.75)] [grid-area:1/1] [backface-visibility:hidden] hover:-translate-y-1 motion-safe:transition-transform"
                >
                  {/* Schnur über dem Packpapier */}
                  <span aria-hidden className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-[#7a4f30]/50" />
                  <span aria-hidden className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-[#7a4f30]/50" />
                  <span className="relative rounded-md bg-parchment px-3 py-2 shadow-md">
                    <span aria-hidden className="block font-serif text-4xl font-semibold text-terracotta">
                      ?
                    </span>
                    <span className="block font-hand text-lg leading-tight text-ink">{teaser(book, t)}</span>
                  </span>
                  <span className="relative rounded-full bg-cocoa/70 px-3 py-1 text-xs font-semibold text-cream group-hover:bg-cocoa">
                    {t.blindDate.reveal(i + 1)}
                  </span>
                </button>

                {/* Rückseite: das Buch hinter dem Packpapier */}
                <div
                  aria-hidden={!isRevealed}
                  inert={!isRevealed}
                  className="paper flex flex-col items-center gap-2 p-4 text-center [grid-area:1/1] [backface-visibility:hidden] [transform:rotateY(180deg)]"
                >
                  <BookCover
                    coverId={book.coverId}
                    title={book.title}
                    size="M"
                    sizes="128px"
                    className="w-24 sm:w-28"
                    locale={locale}
                  />
                  <h3
                    ref={(el) => {
                      titleRefs.current[i] = el;
                    }}
                    tabIndex={-1}
                    className="line-clamp-2 font-serif text-base leading-snug font-semibold text-ink"
                  >
                    {book.title}
                  </h3>
                  {book.authors.length > 0 && <p className="line-clamp-1 text-xs text-ink-soft">{book.authors.join(", ")}</p>}
                  <Link
                    href={`/book/${book.olid}`}
                    className="text-xs font-semibold text-terracotta-deep underline decoration-terracotta/40 underline-offset-2 hover:decoration-terracotta"
                  >
                    {t.blindDate.toBook}
                    <span className="sr-only">{t.blindDate.toBookTitle(book.title)}</span>
                  </Link>
                  <div className="mt-auto">
                    {!loggedIn ? (
                      <Link href="/login" className="btn-ghost-ink px-3 py-1.5 text-xs">
                        {t.blindDate.loginAndSave}
                      </Link>
                    ) : isAdded ? (
                      <p className="rounded-full bg-moss/15 px-3 py-1.5 text-xs font-semibold text-[#56652a]">
                        {t.blindDate.onWantToRead}
                      </p>
                    ) : (
                      <button type="button" onClick={() => wantToRead(book)} className="btn-primary px-3 py-1.5 text-xs">
                        {t.swipe.want}
                        <span className="sr-only">{t.blindDate.wantTitle(book.title)}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <button type="button" onClick={newRound} className="btn-ghost">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4" />
        </svg>
        {t.blindDate.newRound}
      </button>

      <p role="status" className="sr-only">
        {message}
      </p>
    </div>
  );
}
