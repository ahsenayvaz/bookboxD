import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { FloatingMotes } from "@/components/ReadingNook";
import { Shelf } from "@/components/Shelf";
import { TOP_BOOKS_MIN, getTopBooks } from "@/lib/community";
import type { Dictionary, Locale } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { getCurrentUser } from "@/lib/dal";
import { getTrendingBooks } from "@/lib/openlibrary";

// Symbole der Funktionskacheln; Titel und Texte kommen aus dem Wörterbuch (gleiche Reihenfolge)
const FEATURE_ICONS = [
  "M4 5h4v14H4zM10 5h4v14h-4zM16.5 5.5l3.5 1-3.5 13-3.5-1z",
  "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
  "M5 19l1-4L16 5l3 3L9 18zM14 7l3 3",
  "M12 21c-4 0-6.5-2.6-6.5-6 0-4 3.5-5.5 3.5-9.5 2.5 1.5 3 3.5 3 5 1-1 1.5-2.5 1.5-3.5 2.5 2 4 5 4 8 0 3.4-2.5 6-5.5 6z",
  "M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zm0-5a4 4 0 1 1 0-8 4 4 0 0 1 0 8z",
  "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 19c.5-3 2.8-5 5.5-5s5 2 5.5 5m-2-4.6c1.2-.9 2.7-1.4 4.5-1.4 2.7 0 5 2 5.5 5",
] as const;

export default async function HomePage() {
  const { t, locale } = await getI18n();

  return (
    <>
      <section className="relative overflow-hidden">
        <FloatingMotes />
        <div className="relative mx-auto grid max-w-[1040px] items-center gap-6 px-4 pt-12 pb-10 md:grid-cols-[1.1fr_0.9fr] md:pt-16">
          <div className="motion-safe:animate-fade-up">
            <p className="inline-block -rotate-2 font-hand text-2xl text-ember">{t.home.kicker}</p>
            <h1 className="mt-3 font-serif text-[2.4rem] leading-[1.08] font-semibold text-cream [font-variation-settings:'SOFT'_100,'opsz'_96] sm:text-[3.3rem]">
              {t.home.title}
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-sand">
              {t.home.lead}
            </p>
            <Suspense fallback={<div className="h-[52px]" />}>
              <HeroCallToAction t={t} />
            </Suspense>
          </div>
          <Image
            src="/night-train.svg"
            alt={t.home.heroAlt}
            width={420}
            height={360}
            loading="eager"
            className="mx-auto h-auto w-full max-w-[440px] motion-safe:animate-fade-in"
          />
        </div>
      </section>

      <div className="mx-auto max-w-[1040px] px-4">
        <section aria-labelledby="top-books" className="mt-6">
          <div className="flex items-baseline gap-4">
            <h2 id="top-books" className="ornament-heading flex-1">
              {t.home.topHeading}
            </h2>
            <Link href="/top" className="mb-5 shrink-0 text-sm font-semibold text-ember hover:text-honey">
              {t.home.toRanking}
            </Link>
          </div>
          <Suspense fallback={<ShelfSkeleton />}>
            <TopBooks t={t} locale={locale} />
          </Suspense>
        </section>

        <section aria-labelledby="trending" className="mt-16">
          <h2 id="trending" className="ornament-heading">
            {t.home.trendingHeading}
          </h2>
          <Suspense fallback={<ShelfSkeleton />}>
            <TrendingBooks t={t} locale={locale} />
          </Suspense>
        </section>

        <figure className="mx-auto my-24 max-w-2xl text-center">
          <span aria-hidden className="block font-serif text-7xl leading-none text-terracotta/60">“</span>
          <blockquote className="-mt-6 font-serif text-2xl leading-snug text-cream italic [font-variation-settings:'SOFT'_100] sm:text-[1.75rem]">
            {t.home.quote}
          </blockquote>
          <figcaption className="mt-4 font-hand text-xl text-tan">{t.home.quoteAuthor}</figcaption>
        </figure>

        <section aria-labelledby="features">
          <h2 id="features" className="ornament-heading">
            {t.home.featuresHeading}
          </h2>
          <ul className="grid gap-6 sm:grid-cols-2 md:grid-cols-3">
            {t.home.features.map(([title, text], i) => (
              <li
                key={title}
                className={`paper relative overflow-hidden p-6 pt-8 transition-transform duration-500 hover:rotate-0 hover:-translate-y-1 ${
                  i % 2 ? "rotate-[0.8deg]" : "-rotate-[0.8deg]"
                }`}
              >
                {/* rote Kopflinie wie auf einer alten Karteikarte */}
                <span aria-hidden className="absolute inset-x-0 top-4 h-px bg-terracotta/50" />
                <svg viewBox="0 0 24 24" className="mb-3 h-7 w-7 text-terracotta" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
                  <path d={FEATURE_ICONS[i]} />
                </svg>
                <h3 className="font-serif text-lg font-semibold text-ink">{title}</h3>
                <p className="mt-1.5 leading-relaxed text-ink-soft">{text}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

async function HeroCallToAction({ t }: { t: Dictionary }) {
  const user = await getCurrentUser();

  if (user) {
    return (
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Link href="/search" className="btn-primary px-6 py-3 text-base">
          {t.home.nextBook}
        </Link>
        <p className="font-hand text-2xl text-sand">
          {t.home.welcomeBefore}{" "}
          <Link href={`/u/${user.username}`} className="text-ember hover:text-honey">
            {user.username}
          </Link>
          {t.home.welcomeAfter}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-8 flex flex-wrap items-center gap-3">
      <Link href="/register" className="btn-primary px-6 py-3 text-base">
        {t.home.getCozy}
      </Link>
      <Link href="/search" className="btn-ghost px-6 py-3 text-base">
        {t.home.browse}
      </Link>
    </div>
  );
}

function ShelfSkeleton() {
  return (
    <div>
      <div className="grid grid-cols-3 gap-4 px-3 pt-4 sm:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="aspect-[2/3] animate-pulse rounded bg-bark/70 max-sm:[&:nth-child(n+4)]:hidden" />
        ))}
      </div>
      <div className="shelf-plank" aria-hidden />
    </div>
  );
}

// ID-23: meistgelesene Bücher der Community; mit zu wenigen Daten nur ein Hinweis
async function TopBooks({ t, locale }: { t: Dictionary; locale: Locale }) {
  await connection();
  const books = await getTopBooks();
  if (books.length < TOP_BOOKS_MIN) {
    return (
      <p className="font-hand text-xl text-tan">{t.home.topEmpty}</p>
    );
  }
  return (
    <div className="space-y-10">
      <Shelf books={books.slice(0, 6)} locale={locale} />
      {books.length > 6 && <Shelf books={books.slice(6)} locale={locale} />}
    </div>
  );
}

async function TrendingBooks({ t, locale }: { t: Dictionary; locale: Locale }) {
  const books = await getTrendingBooks();
  if (books.length === 0) {
    return <p className="text-dusk">{t.home.trendingEmpty}</p>;
  }
  return (
    <div className="space-y-10">
      <Shelf books={books.slice(0, 6)} locale={locale} />
      {books.length > 6 && <Shelf books={books.slice(6, 12)} locale={locale} />}
    </div>
  );
}
