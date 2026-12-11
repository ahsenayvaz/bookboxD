import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BlindDate } from "@/components/BlindDate";
import { SwipeDeck } from "@/components/SwipeDeck";
import type { Dictionary } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { getCurrentUser } from "@/lib/dal";
import { getRecommendations, splitPool } from "@/lib/recommendations";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.discover.metaTitle };
}

// ID-24 (Wischgeste) und ID-28 (Blind Date mit einem Buch)
export default async function DiscoverPage() {
  const { t } = await getI18n();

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
        <Discover t={t} />
      </Suspense>
    </div>
  );
}

async function Discover({ t }: { t: Dictionary }) {
  const user = await getCurrentUser();
  const { books, subjects, personalized } = await getRecommendations(user?.id ?? null);
  const { swipe, blindDate } = splitPool(books);
  const loggedIn = Boolean(user);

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

      <div className="mt-10 grid gap-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
        <section aria-labelledby="swipe-heading" className="motion-safe:animate-fade-up">
          <h2 id="swipe-heading" className="ornament-heading">
            {t.discover.swipeHeading}
          </h2>
          <SwipeDeck books={swipe} loggedIn={loggedIn} />
        </section>

        <section
          aria-labelledby="blind-date-heading"
          className="motion-safe:animate-fade-up"
          style={{ animationDelay: "120ms" }}
        >
          <h2 id="blind-date-heading" className="ornament-heading">
            {t.discover.blindDateHeading}
          </h2>
          <p className="-mt-2 mb-6 text-sm text-sand">
            {t.discover.blindDateIntro}
          </p>
          <BlindDate books={blindDate} loggedIn={loggedIn} />
        </section>
      </div>
    </>
  );
}

function DiscoverSkeleton() {
  return (
    <div className="mt-10 grid gap-14 lg:grid-cols-2 lg:gap-10" aria-hidden>
      <div className="mx-auto h-[420px] w-full max-w-[300px] animate-pulse rounded-xl bg-bark/70" />
      <div className="grid grid-cols-2 gap-4 sm:gap-8">
        <div className="h-[340px] animate-pulse rounded-xl bg-bark/70" />
        <div className="h-[340px] animate-pulse rounded-xl bg-bark/70" />
      </div>
    </div>
  );
}
