import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BlindDate } from "@/components/BlindDate";
import { SwipeDeck } from "@/components/SwipeDeck";
import { getCurrentUser } from "@/lib/dal";
import { getRecommendations, splitPool } from "@/lib/recommendations";

export const metadata: Metadata = { title: "Entdecken" };

// ID-24 (Wischgeste) und ID-28 (Blind Date mit einem Buch)
export default function DiscoverPage() {
  return (
    <div className="mx-auto max-w-[1040px] px-4 pt-10">
      <div className="motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">Lust auf etwas Neues?</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">Entdecken</h1>
        {/* Gemeinschaftslisten sind auf kleinen Bildschirmen nicht in der Kopfzeile – hier erreichbar */}
        <nav aria-label="Weitere Listen" className="mt-4 flex flex-wrap gap-3 text-sm">
          <Link href="/top" className="btn-ghost">
            Top 10 der Community
          </Link>
          <Link href="/buch-des-monats" className="btn-ghost">
            Buch des Monats
          </Link>
        </nav>
      </div>

      <Suspense fallback={<DiscoverSkeleton />}>
        <Discover />
      </Suspense>
    </div>
  );
}

async function Discover() {
  const user = await getCurrentUser();
  const { books, subjects, personalized } = await getRecommendations(user?.id ?? null);
  const { swipe, blindDate } = splitPool(books);
  const loggedIn = Boolean(user);

  return (
    <>
      <p className="mt-3 max-w-2xl text-sand">
        {personalized ? (
          <>
            Passend zu deinen Lieblingsthemen:{" "}
            <span className="font-semibold text-cream">{subjects.join(", ")}</span>.
          </>
        ) : loggedIn ? (
          "Sobald du Bücher als „Gelesen“ oder „Lese ich“ markierst, werden die Empfehlungen persönlicher. Bis dahin: was gerade viele lesen."
        ) : (
          "Was gerade viele lesen – melde dich an, um Bücher direkt auf deine Liste „Will lesen“ zu setzen."
        )}
      </p>

      <div className="mt-10 grid gap-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
        <section aria-labelledby="swipe-heading" className="motion-safe:animate-fade-up">
          <h2 id="swipe-heading" className="ornament-heading">
            Wisch dich durch
          </h2>
          <SwipeDeck books={swipe} loggedIn={loggedIn} />
        </section>

        <section
          aria-labelledby="blind-date-heading"
          className="motion-safe:animate-fade-up"
          style={{ animationDelay: "120ms" }}
        >
          <h2 id="blind-date-heading" className="ornament-heading">
            Blind Date mit einem Buch
          </h2>
          <p className="-mt-2 mb-6 text-sm text-sand">
            Zwei Bücher, eingeschlagen in Packpapier. Nur ein kleiner Hinweis verrät etwas – deck auf, was dich neugierig
            macht.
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
