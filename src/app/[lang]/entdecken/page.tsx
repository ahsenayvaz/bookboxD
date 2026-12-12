import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BlindDate } from "@/components/BlindDate";
import { DiscoverTabs } from "@/components/DiscoverTabs";
import { SwipeDeck } from "@/components/SwipeDeck";
import type { Dictionary, Locale } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { pairFor } from "@/lib/blind-date";
import { getCurrentUser } from "@/lib/dal";
import { getRecommendations, getTeasers, splitPool } from "@/lib/recommendations";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.discover.metaTitle };
}

// ID-24 (Wischgeste) und ID-28 (Blind Date mit einem Buch) – als Tabs
// Statische Hülle: Überschrift und Links. Alles Persönliche (Cookie) und der gewählte Tab (?modus=…, per
// useSearchParams in DiscoverTabs) stecken in der Suspense-Grenze; die Seite selbst liest keine searchParams.
export default async function DiscoverPage() {
  const { t, locale } = await getI18n();

  return (
    <div className="mx-auto max-w-[1040px] px-4 pt-10">
      <div className="motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">{t.discover.kicker}</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">{t.discover.title}</h1>
        {/* Gemeinschaftslisten sind auf kleinen Bildschirmen nicht in der Kopfzeile – hier erreichbar */}
        <nav aria-label={t.discover.moreLists} className="mt-4 flex flex-wrap gap-3 text-sm">
          <Link href="/top" className="btn-ghost">
            {t.discover.top}
          </Link>
          <Link href="/buch-des-monats" className="btn-ghost">
            {t.discover.bookOfTheMonth}
          </Link>
        </nav>
      </div>

      <Suspense fallback={<DiscoverSkeleton />}>
        <Discover t={t} locale={locale} />
      </Suspense>
    </div>
  );
}

async function Discover({ t, locale }: { t: Dictionary; locale: Locale }) {
  const user = await getCurrentUser();
  const { books, subjects, personalized } = await getRecommendations(user?.id ?? null);
  const { swipe, blindDate } = splitPool(books);
  const loggedIn = Boolean(user);
  // Teaser nur für das erste Blind-Date-Paar; bewusst nicht abgewartet – das Promise wird an den Client
  // gestreamt und dort per use() aufgelöst, sodass Wischstapel und Karten nicht auf Open Library warten.
  // Weitere Runden lädt BlindDate per Server Action nach.
  const teasers = getTeasers(pairFor(blindDate, 0), locale);

  return (
    <>
      <p className="mt-3 max-w-2xl text-sand">
        {personalized ? (
          <>
            {t.discover.personalized}{" "}
            <span className="font-semibold text-cream">{subjects.join(", ")}</span>.
          </>
        ) : loggedIn ? (
          t.discover.loggedInHint
        ) : (
          t.discover.guestHint
        )}
      </p>

      <DiscoverTabs
        swipe={
          <>
            <p className="mx-auto mb-6 max-w-md text-center text-sm text-sand">{t.discover.swipeIntro}</p>
            <SwipeDeck books={swipe} loggedIn={loggedIn} />
          </>
        }
        blindDate={
          <>
            <p className="mx-auto mb-6 max-w-md text-center text-sm text-sand">{t.discover.blindDateIntro}</p>
            <BlindDate books={blindDate} loggedIn={loggedIn} initialTeasers={teasers} />
          </>
        }
      />
    </>
  );
}

function DiscoverSkeleton() {
  return (
    <div className="mt-8" aria-hidden>
      <div className="mx-auto h-11 w-64 animate-pulse rounded-full bg-bark/70" />
      <div className="mx-auto mt-8 h-4 w-72 max-w-full animate-pulse rounded bg-bark/50" />
      <div className="mx-auto mt-6 h-[420px] w-full max-w-[300px] animate-pulse rounded-xl bg-bark/70" />
    </div>
  );
}
