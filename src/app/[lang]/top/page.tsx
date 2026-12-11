import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BookCover } from "@/components/BookCover";
import type { Dictionary, Locale } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { TOP_BOOKS_MIN, getTopBooks } from "@/lib/community";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.top.metaTitle, description: t.top.metaDescription };
}

// ID-23: Top 10 der meistgelesenen Bücher
export default async function TopPage() {
  const { t, locale } = await getI18n();

  return (
    <div className="mx-auto max-w-[760px] px-4 pt-10">
      <div className="motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">{t.top.kicker}</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">
          {t.top.title}
        </h1>
        <p className="mt-3 max-w-xl leading-relaxed text-sand">
          {t.top.intro}
        </p>
      </div>

      <Suspense fallback={<TopListSkeleton />}>
        <TopList t={t} locale={locale} />
      </Suspense>
    </div>
  );
}

async function TopList({ t, locale }: { t: Dictionary; locale: Locale }) {
  // Daten aus der Datenbank erst zur Anfragezeit laden (kein Prerendering); die Liste selbst ist kurz gecacht
  await connection();
  const books = await getTopBooks();

  if (books.length < TOP_BOOKS_MIN) {
    return (
      <div className="paper mt-10 p-8 text-center">
        <p className="font-hand text-2xl text-terracotta-deep">{t.top.fillingTitle}</p>
        <p className="mx-auto mt-2 max-w-md leading-relaxed text-ink-soft">
          {t.top.fillingText(TOP_BOOKS_MIN)}
        </p>
        <Link href="/search" className="btn-primary mt-5">
          {t.top.discover}
        </Link>
      </div>
    );
  }

  return (
    <ol className="mt-10 space-y-3">
      {books.map((book, i) => (
        <li
          key={book.olid}
          className="motion-safe:animate-fade-up"
          style={{ animationDelay: `${Math.min(i, 9) * 60}ms` }}
        >
          <Link
            href={`/book/${book.olid}`}
            className="group flex items-center gap-4 rounded-xl border border-line bg-walnut/60 p-3 pr-5 transition-colors hover:border-ember/60 hover:bg-bark/70"
          >
            <span
              aria-hidden
              className={`w-10 shrink-0 text-center font-serif text-3xl font-semibold tabular-nums ${
                i < 3 ? "text-ember" : "text-tan"
              }`}
            >
              {i + 1}
            </span>
            <span className="sr-only">{t.common.place(i + 1)}</span>
            <BookCover
              coverId={book.coverId}
              title={book.title}
              size="M"
              sizes="56px"
              className="w-14 shrink-0"
              locale={locale}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-serif text-lg font-semibold text-cream group-hover:text-ember">
                {book.title}
              </span>
              {book.authors.length > 0 && (
                <span className="block truncate text-sm text-sand">{book.authors.join(", ")}</span>
              )}
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-serif text-2xl font-semibold text-cream tabular-nums">{book.readCount}</span>
              <span className="block text-xs text-dusk">{t.top.timesRead}</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function TopListSkeleton() {
  return (
    <div className="mt-10 space-y-3" aria-hidden>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-[108px] rounded-xl bg-bark/60 motion-safe:animate-pulse" />
      ))}
    </div>
  );
}
