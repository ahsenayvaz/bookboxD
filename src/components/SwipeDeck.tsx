"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useRef, useState, useTransition } from "react";
import { setReadingStatus } from "@/actions/library";
import type { BookSummary } from "@/lib/openlibrary";
import { BookCover } from "./BookCover";

type Direction = "left" | "right";
type FlyingCardState = { key: number; book: BookSummary; dir: Direction; dx: number };

/** Ab dieser Wischstrecke (px) gilt eine Karte als entschieden */
const SWIPE_THRESHOLD = 110;
/** Kleinere Bewegungen zählen noch als Klick (z. B. auf „Details ansehen“) */
const DRAG_TOLERANCE = 6;

function canAnimate() {
  return (
    typeof document !== "undefined" &&
    typeof document.body.animate === "function" &&
    !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

function plural(n: number) {
  return n === 1 ? "1 Buch" : `${n} Bücher`;
}

// ID-24: Buchempfehlungen per Wischgeste – rechts „Will lesen“, links überspringen
export function SwipeDeck({ books, loggedIn }: { books: BookSummary[]; loggedIn: boolean }) {
  const router = useRouter();
  const hintId = useId();
  // Nur der erste Stand zählt: „Will lesen“ lädt die Seite neu (refresh), der Stapel soll dabei nicht springen
  const [queue, setQueue] = useState(books);
  const [initialCount] = useState(books.length);
  // Übersprungene Bücher bleiben nur im Browser (keine Datenbank)
  const [skipped, setSkipped] = useState<BookSummary[]>([]);
  const [added, setAdded] = useState<BookSummary[]>([]);
  const [message, setMessage] = useState<{ id: number; text: string; tone: "added" | "skipped" | "error" } | null>(null);
  const [flying, setFlying] = useState<FlyingCardState[]>([]);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [, startTransition] = useTransition();

  const deckRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startX: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const pendingFocus = useRef<"deck" | "end" | null>(null);
  const counter = useRef(0);

  const top = queue[0];

  // Fokus nicht verlieren, wenn der Stapel leer wird oder neu beginnt
  useEffect(() => {
    if (pendingFocus.current === "end" && queue.length === 0) endRef.current?.focus();
    if (pendingFocus.current === "deck" && queue.length > 0) deckRef.current?.focus();
    pendingFocus.current = null;
  }, [queue.length]);

  function announce(text: string, tone: "added" | "skipped" | "error") {
    setMessage({ id: ++counter.current, text, tone });
  }

  function decide(dir: Direction, fromDx = 0) {
    const book = top;
    if (!book) return;

    if (dir === "right" && !loggedIn) {
      router.push("/login");
      return;
    }

    if (queue.length === 1 && deckRef.current?.contains(document.activeElement)) pendingFocus.current = "end";
    if (canAnimate()) setFlying((f) => [...f, { key: ++counter.current, book, dir, dx: fromDx }]);
    setQueue((q) => q.filter((b) => b.olid !== book.olid));

    if (dir === "left") {
      setSkipped((s) => [...s, book]);
      announce(`„${book.title}“ übersprungen.`, "skipped");
      return;
    }

    // Optimistisch: Karte ist sofort weg, das Speichern läuft im Hintergrund
    setAdded((a) => [...a, book]);
    announce(`„${book.title}“ steht jetzt auf deiner Liste „Will lesen“.`, "added");
    startTransition(async () => {
      try {
        await setReadingStatus(book.olid, "WANT_TO_READ");
      } catch {
        setAdded((a) => a.filter((b) => b.olid !== book.olid));
        setQueue((q) => [book, ...q.filter((b) => b.olid !== book.olid)]);
        announce(`„${book.title}“ konnte nicht gemerkt werden – bitte versuch es noch einmal.`, "error");
      }
    });
  }

  function restartWithSkipped() {
    pendingFocus.current = "deck";
    setQueue(skipped);
    setSkipped([]);
    setMessage(null);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    if (!top || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    decide(e.key === "ArrowRight" ? "right" : "left");
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { startX: e.clientX, moved: false };
    suppressClick.current = false;
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const delta = e.clientX - d.startX;
    if (!d.moved && Math.abs(delta) > DRAG_TOLERANCE) {
      // Erst ab echter Bewegung festhalten, damit Klicks auf Links normal funktionieren
      d.moved = true;
      setDragging(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    if (d.moved) setDx(delta);
  }

  function endDrag(e: React.PointerEvent<HTMLDivElement>, cancelled = false) {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    suppressClick.current = true;
    const delta = e.clientX - d.startX;
    setDragging(false);
    setDx(0);
    if (cancelled) return;
    if (delta > SWIPE_THRESHOLD) decide("right", delta);
    else if (delta < -SWIPE_THRESHOLD) decide("left", delta);
  }

  const progress = Math.min(Math.abs(dx) / SWIPE_THRESHOLD, 1);

  return (
    <div className="flex flex-col items-center gap-5">
      <div
        ref={deckRef}
        role="group"
        aria-roledescription="Kartenstapel"
        aria-label="Buchempfehlungen"
        aria-describedby={hintId}
        tabIndex={top ? 0 : -1}
        onKeyDown={onKeyDown}
        className="grid w-full max-w-[300px] rounded-xl"
      >
        {top ? (
          <>
            {/* Karten darunter: nur Dekoration */}
            {queue.slice(1, 3).map((book, i) => (
              <div
                key={book.olid}
                aria-hidden
                inert
                className={`pointer-events-none [grid-area:1/1] transition-transform duration-300 motion-reduce:transition-none ${
                  i === 0 ? "translate-y-3 scale-[0.96] rotate-[1.5deg]" : "translate-y-6 scale-[0.92] -rotate-[1.5deg]"
                }`}
                style={{ zIndex: 2 - i }}
              >
                <DeckCard book={book} />
              </div>
            ))}

            <div
              key={top.olid}
              data-testid="swipe-card"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={(e) => endDrag(e)}
              onPointerCancel={(e) => endDrag(e, true)}
              onClickCapture={(e) => {
                if (!suppressClick.current) return;
                suppressClick.current = false;
                e.preventDefault();
                e.stopPropagation();
              }}
              onDragStart={(e) => e.preventDefault()}
              className={`relative z-10 cursor-grab touch-pan-y select-none [grid-area:1/1] active:cursor-grabbing ${
                dragging ? "" : "transition-transform duration-300 ease-out motion-reduce:transition-none"
              }`}
              style={{ transform: dx ? `translateX(${dx}px) rotate(${dx / 18}deg)` : undefined }}
            >
              <DeckCard book={top} interactive />
              <span
                aria-hidden
                className="pointer-events-none absolute top-6 left-5 -rotate-12 rounded-md border-[3px] border-moss bg-parchment/80 px-2 py-0.5 font-serif text-lg font-bold tracking-wide text-[#56652a] uppercase"
                style={{ opacity: dx > 0 ? progress : 0 }}
              >
                Will lesen
              </span>
              <span
                aria-hidden
                className="pointer-events-none absolute top-6 right-5 rotate-12 rounded-md border-[3px] border-terracotta bg-parchment/80 px-2 py-0.5 font-serif text-lg font-bold tracking-wide text-terracotta-deep uppercase"
                style={{ opacity: dx < 0 ? progress : 0 }}
              >
                Weiter
              </span>
            </div>
          </>
        ) : (
          <div ref={endRef} tabIndex={-1} className="paper flex flex-col items-center gap-3 p-6 text-center [grid-area:1/1]">
            <p className="font-serif text-lg font-semibold text-ink">
              {initialCount === 0 ? "Gerade keine Empfehlungen" : "Stapel durchgeblättert!"}
            </p>
            <p className="text-sm text-ink-soft">
              {initialCount === 0
                ? "Open Library antwortet gerade nicht – schau gleich noch einmal vorbei."
                : added.length > 0
                  ? `${plural(added.length)} gemerkt.`
                  : "Diesmal war nichts für dich dabei."}
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              {skipped.length > 0 && (
                <button type="button" onClick={restartWithSkipped} className="btn-ghost-ink">
                  Übersprungene noch einmal ansehen ({skipped.length})
                </button>
              )}
              {added.length > 0 && (
                <Link href="/library?status=WANT_TO_READ" className="btn-primary">
                  Zu „Will lesen“
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Weggewischte Karte fliegt aus dem Bild */}
        {flying.map((f) => (
          <FlyingCard key={f.key} card={f} onDone={() => setFlying((all) => all.filter((x) => x.key !== f.key))} />
        ))}
      </div>

      {top && (
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => decide("left")} className="btn-ghost">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
            Überspringen
          </button>
          {loggedIn ? (
            <button type="button" onClick={() => decide("right")} className="btn-primary">
              Will lesen
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
                <path d="M6 3.5h12v17l-6-4.5-6 4.5z" />
              </svg>
            </button>
          ) : (
            <Link href="/login" className="btn-primary">
              Will lesen
              <span className="sr-only">(Anmeldung erforderlich)</span>
            </Link>
          )}
        </div>
      )}

      <p id={hintId} className="max-w-[320px] text-center text-xs text-tan">
        {loggedIn
          ? "Nach rechts wischen oder → drücken: „Will lesen“. Nach links wischen oder ← drücken: überspringen."
          : "Nach links wischen oder ← drücken: überspringen. Zum Merken bitte anmelden."}
        {top && <span className="block text-dusk">Noch {plural(queue.length)} im Stapel</span>}
      </p>

      <div role="status" className="min-h-9">
        {message && (
          <p
            key={message.id}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold motion-safe:animate-fade-up ${
              message.tone === "added"
                ? "bg-moss/20 text-[#c8d39a] light:text-[#4a5723]"
                : message.tone === "error"
                  ? "bg-[#8f2f1c]/25 text-error"
                  : "bg-bark text-sand"
            }`}
          >
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}

function DeckCard({ book, interactive = false }: { book: BookSummary; interactive?: boolean }) {
  return (
    <article className="paper flex flex-col items-center gap-3 p-5 [&_img]:pointer-events-none">
      <BookCover coverId={book.coverId} title={book.title} sizes="192px" className="w-40 sm:w-48" />
      <div className="w-full text-center">
        <h3 className="line-clamp-2 font-serif text-lg leading-snug font-semibold text-ink">{book.title}</h3>
        {book.authors.length > 0 && <p className="truncate text-sm text-ink-soft">{book.authors.join(", ")}</p>}
        {book.publishedYear && <p className="text-xs text-ink-soft/80">Erstmals erschienen {book.publishedYear}</p>}
      </div>
      {interactive && (
        <Link
          href={`/book/${book.olid}`}
          className="text-sm font-semibold text-terracotta-deep underline decoration-terracotta/40 underline-offset-2 hover:decoration-terracotta"
        >
          Details ansehen<span className="sr-only"> zu „{book.title}“</span>
        </Link>
      )}
    </article>
  );
}

function FlyingCard({ card, onDone }: { card: FlyingCardState; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const finish = useEffectEvent(onDone);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sign = card.dir === "right" ? 1 : -1;
    const animation = el.animate(
      [
        { transform: `translateX(${card.dx}px) rotate(${card.dx / 18}deg)`, opacity: 1 },
        { transform: `translateX(${sign * 150}%) rotate(${sign * 22}deg)`, opacity: 0 },
      ],
      { duration: 380, easing: "cubic-bezier(0.4, 0, 0.7, 1)", fill: "forwards" },
    );
    animation.onfinish = () => finish();
    return () => animation.cancel();
  }, [card.dir, card.dx]);

  return (
    <div ref={ref} aria-hidden inert className="pointer-events-none relative z-20 [grid-area:1/1]">
      <DeckCard book={card.book} />
    </div>
  );
}
