"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useId, useRef, useState, useTransition } from "react";
import { loadBlindDateTeasers } from "@/actions/discover";
import { setReadingStatus } from "@/actions/library";
import type { Locale } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { pairFor, pickVariant } from "@/lib/blind-date";
import type { BookSummary } from "@/lib/openlibrary";
import type { Teaser } from "@/lib/teaser";
import { BookCover } from "./BookCover";

type TeaserMap = Record<string, Teaser>;
/** Geladene Teaser weiterer Runden; „error“, wenn das Laden fehlschlug (dann allgemeiner Hinweis) */
type LoadedTeasers = Record<string, Teaser | "error">;

const NO_TEASERS: Promise<TeaserMap> = Promise.resolve({});

/**
 * ID-28: „Blind Date mit einem Buch“ – zwei verdeckte Bücher mit je einem neugierig machenden Satz.
 * Wer eins wählt, bekommt nur dieses zu sehen; das andere verschwindet ungeöffnet.
 *
 * Teaser: Die erste Runde rendert der Server mit (`initialTeasers`, ein noch laufendes Promise – blockiert nichts).
 * Für jede weitere Runde lädt der Client per Server Action vorab das *nächste* Paar, sodass „Neue Runde“
 * sofort Hinweise zeigt, aber nie mehr als zwei Bücher pro Runde bei Open Library abgefragt werden.
 */
export function BlindDate({
  books,
  loggedIn,
  initialTeasers = NO_TEASERS,
}: {
  books: BookSummary[];
  loggedIn: boolean;
  initialTeasers?: Promise<TeaserMap>;
}) {
  // Pool und erste Teaser beim ersten Rendern festhalten: „Will lesen“ lädt die Seite neu (refresh) und
  // verkleinert den Pool, das gewählte Buch soll dabei aber nicht wechseln
  const [pool] = useState(books);
  const [serverTeasers] = useState(initialTeasers);
  const [loaded, setLoaded] = useState<LoadedTeasers>({});
  const requested = useRef(new Set<string>());
  const [round, setRound] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const [message, setMessage] = useState("");
  const [, startTransition] = useTransition();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const firstCardRef = useRef<HTMLButtonElement>(null);
  const focusFirstCard = useRef(false);
  const id = useId();
  const { t, locale } = useI18n();

  const pair = pairFor(pool, round);

  // Teaser für diese und die nächste Runde nachladen (die Bücher der ersten Runde liefert der Server)
  useEffect(() => {
    const first = new Set(pairFor(pool, 0).map((b) => b.olid));
    const wanted = [...pairFor(pool, round), ...pairFor(pool, round + 1)].filter((b) => {
      if (first.has(b.olid) || requested.current.has(b.olid)) return false;
      requested.current.add(b.olid);
      return true;
    });
    for (let i = 0; i < wanted.length; i += 2) {
      const batch = wanted.slice(i, i + 2);
      const settle = (result: TeaserMap) =>
        setLoaded((prev) => {
          const next = { ...prev };
          for (const b of batch) next[b.olid] = result[b.olid] ?? "error";
          return next;
        });
      loadBlindDateTeasers(batch.map(({ olid, title, authors }) => ({ olid, title, authors })))
        .then(settle)
        .catch(() => settle({}));
    }
  }, [pool, round]);

  // Nach „Neue Runde“ aus der Ergebnisansicht den Fokus auf die erste verdeckte Karte setzen
  useEffect(() => {
    if (!focusFirstCard.current) return;
    focusFirstCard.current = false;
    firstCardRef.current?.focus();
  }, [round]);

  if (pair.length === 0) {
    return <p className="paper p-6 text-center text-ink-soft">{t.blindDate.empty}</p>;
  }

  function choose(i: number) {
    setChosen(i);
    setMessage(t.blindDate.revealed(pair[i].title));
    // Fokus auf den Titel des gewählten Buchs, damit Screenreader direkt weiterlesen
    requestAnimationFrame(() => titleRef.current?.focus());
  }

  function newRound() {
    focusFirstCard.current = chosen !== null;
    setRound((r) => r + 1);
    setChosen(null);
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

  const newRoundButton = (className: string) => (
    <button type="button" onClick={newRound} className={className}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4" />
      </svg>
      {t.blindDate.newRound}
    </button>
  );

  const teaserFor = (book: BookSummary, variant: "card" | "revealed", teaserId?: string) => (
    <Suspense fallback={<TeaserPlaceholder label={t.blindDate.teaserLoading} />}>
      <TeaserText book={book} serverTeasers={serverTeasers} loaded={loaded} variant={variant} id={teaserId} />
    </Suspense>
  );

  if (chosen !== null) {
    const book = pair[chosen];
    const isAdded = added.has(book.olid);
    return (
      <div className="flex flex-col items-center gap-6">
        <div className="relative w-full max-w-[640px]">
          <article
            key={`${round}-${chosen}`}
            data-testid="blind-date-chosen"
            className="paper relative flex flex-col items-center gap-5 p-6 text-center motion-safe:animate-unwrap sm:flex-row sm:items-start sm:gap-7 sm:p-8 sm:text-left"
          >
            <BookCover
              coverId={book.coverId}
              title={book.title}
              size="M"
              sizes="160px"
              className="w-32 shrink-0 sm:w-40"
              locale={locale}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="font-hand text-xl text-terracotta-deep">{t.blindDate.yourDate}</p>
              <h3 ref={titleRef} tabIndex={-1} className="font-serif text-2xl leading-tight font-semibold text-ink">
                {book.title}
              </h3>
              {book.authors.length > 0 && <p className="text-sm text-ink-soft">{book.authors.join(", ")}</p>}

              <div className="mt-3 rounded-lg bg-parchment-deep/60 px-4 py-3 text-left">{teaserFor(book, "revealed")}</div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                {!loggedIn ? (
                  <Link href="/login" className="btn-primary px-4 py-2 text-xs">
                    {t.blindDate.loginAndSave}
                  </Link>
                ) : isAdded ? (
                  <p className="rounded-full bg-moss/15 px-4 py-2 text-xs font-semibold text-[#56652a]">{t.blindDate.onWantToRead}</p>
                ) : (
                  <button type="button" onClick={() => wantToRead(book)} className="btn-primary px-4 py-2 text-xs">
                    {t.swipe.want}
                    <span className="sr-only">{t.blindDate.wantTitle(book.title)}</span>
                  </button>
                )}
                <Link href={`/book/${book.olid}`} className="btn-ghost-ink px-4 py-2 text-xs">
                  {t.blindDate.toBook}
                  <span className="sr-only">{t.blindDate.toBookTitle(book.title)}</span>
                </Link>
                {newRoundButton("btn-ghost-ink px-4 py-2 text-xs")}
              </div>
            </div>
          </article>

          {/* Das andere Buch verschwindet ungeöffnet zur Seite (nur Dekoration, ohne Bewegung gar nicht sichtbar) */}
          <div
            aria-hidden
            inert
            data-testid="blind-date-leaving"
            className={`pointer-events-none absolute top-0 z-10 h-full w-1/2 max-sm:hidden motion-reduce:hidden ${
              chosen === 0 ? "right-0 animate-leave-right" : "left-0 animate-leave-left"
            }`}
          >
            <WrappingPaper />
          </div>
        </div>

        <p role="status" className="sr-only">
          {message}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <ul className="grid w-full max-w-[640px] grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-8">
        {pair.map((book, i) => (
          <li key={`${round}-${i}`} className="motion-safe:animate-fade-up" style={{ animationDelay: `${i * 90}ms` }}>
            <button
              ref={i === 0 ? firstCardRef : undefined}
              type="button"
              data-testid={`blind-date-card-${i + 1}`}
              onClick={() => choose(i)}
              aria-labelledby={`${id}-choose-${i}`}
              aria-describedby={`${id}-teaser-${i}`}
              className="group relative isolate flex min-h-[280px] w-full cursor-pointer flex-col items-center justify-center gap-4 overflow-hidden rounded-xl border border-[#a07a50] p-5 text-center shadow-[0_24px_50px_-24px_rgb(0_0_0/0.75)] hover:-translate-y-1 motion-safe:transition-transform sm:min-h-[380px] light:shadow-[0_18px_36px_-20px_rgb(58_38_24/0.55)]"
            >
              <WrappingPaper />
              <span className="relative w-full max-w-[290px] rounded-md bg-parchment px-4 py-3 shadow-md">
                <span aria-hidden className="block font-serif text-3xl leading-none font-semibold text-terracotta">
                  ?
                </span>
                {teaserFor(book, "card", `${id}-teaser-${i}`)}
              </span>
              <span
                id={`${id}-choose-${i}`}
                className="relative rounded-full bg-[#3a2618]/80 px-4 py-1.5 text-xs font-semibold text-[#fff8ee] group-hover:bg-[#3a2618]"
              >
                {t.blindDate.choose(i + 1)}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {newRoundButton("btn-ghost")}

      <p role="status" className="sr-only">
        {message}
      </p>
    </div>
  );
}

/** In Packpapier eingeschlagen, mit Schnur – Hintergrund der verdeckten Karten */
function WrappingPaper() {
  return (
    <span aria-hidden className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-br from-[#c9a477] to-[#a57f55]">
      <span className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-[#7a4f30]/50" />
      <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-[#7a4f30]/50" />
    </span>
  );
}

function TeaserPlaceholder({ label }: { label: string }) {
  return (
    <span className="mt-2 block space-y-1.5" aria-busy="true">
      <span className="sr-only">{label}</span>
      <span aria-hidden className="block h-2.5 w-full rounded bg-ink/10 motion-safe:animate-pulse" />
      <span aria-hidden className="block h-2.5 w-11/12 rounded bg-ink/10 motion-safe:animate-pulse" />
      <span aria-hidden className="mx-auto block h-2.5 w-2/3 rounded bg-ink/10 motion-safe:animate-pulse" />
    </span>
  );
}

function fallbackTeaser(olid: string, t: ReturnType<typeof useI18n>["t"], locale: Locale): Teaser {
  return { text: pickVariant(t.blindDate.teaserGeneric, olid), source: "generic", lang: locale };
}

function TeaserText({
  book,
  serverTeasers,
  loaded,
  variant,
  id,
}: {
  book: BookSummary;
  serverTeasers: Promise<TeaserMap>;
  loaded: LoadedTeasers;
  variant: "card" | "revealed";
  id?: string;
}) {
  const { t, locale } = useI18n();
  const fromServer = use(serverTeasers);
  const entry = loaded[book.olid] ?? fromServer[book.olid];
  if (entry === undefined) return <TeaserPlaceholder label={t.blindDate.teaserLoading} />;

  const teaser = entry === "error" ? fallbackTeaser(book.olid, t, locale) : entry;
  // Zitate (Beschreibung, erster Satz) in Anführungszeichen, eigene Hinweise ohne
  const quoted = teaser.source === "opening" || teaser.source === "blurb";
  const text = quoted ? `${t.common.quoteOpen}${teaser.text}${t.common.quoteClose}` : teaser.text;

  return (
    <span id={id} className="block">
      <span
        className={
          variant === "card"
            ? "mt-1 block font-hand text-lg leading-tight text-terracotta-deep"
            : "block text-xs font-semibold tracking-wide text-ink-soft uppercase"
        }
      >
        {t.blindDate.teaserKicker[teaser.source]}
        <span className="sr-only">: </span>
      </span>
      <span
        lang={teaser.lang}
        className={`block font-serif leading-snug text-ink italic ${variant === "card" ? "mt-1 text-[15px]" : "mt-1 text-base"}`}
      >
        {text}
      </span>
    </span>
  );
}
