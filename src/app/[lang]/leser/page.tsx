import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { BookCover } from "@/components/BookCover";
import { FollowButton } from "@/components/FollowButton";
import { SimilarReaders } from "@/components/SimilarReaders";
import { Stars } from "@/components/Stars";
import { type Dictionary, INTL_LOCALE, type Locale } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { requireUser } from "@/lib/dal";
import { type Activity, getFollowing, getFollowingActivity, getSimilarReaders } from "@/lib/social";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.readers.metaTitle };
}

function formatActivityDate(date: Date, locale: Locale) {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Istanbul",
  }).format(date);
}

function ActivityItem({ item, t, locale }: { item: Activity; t: Dictionary; locale: Locale }) {
  const { user, book } = item;
  return (
    <article className="paper flex gap-4 p-4">
      <Link href={`/book/${book.olid}`} className="w-14 shrink-0 sm:w-16" tabIndex={-1} aria-hidden>
        <BookCover coverId={book.coverId} title={book.title} size="M" sizes="64px" locale={locale} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
          <Avatar src={user.avatarUrl} size={24} alt="" />
          <Link href={`/u/${user.username}`} className="font-semibold text-ink hover:text-terracotta-deep">
            {user.username}
          </Link>
          <span>{item.kind === "finished" ? t.readers.finished : t.readers.reviewed}</span>
          <span aria-hidden>·</span>
          <time dateTime={item.date.toISOString()} className="text-xs">
            {formatActivityDate(item.date, locale)}
          </time>
        </p>
        <Link
          href={`/book/${book.olid}`}
          className="mt-1.5 line-clamp-2 font-serif text-lg leading-snug font-semibold text-ink hover:text-terracotta-deep"
        >
          {book.title}
        </Link>
        {book.authors.length > 0 && <p className="truncate text-sm text-ink-soft">{book.authors.join(", ")}</p>}

        {item.kind === "finished" && item.rating ? <Stars value={item.rating} className="mt-2 text-sm" locale={locale} /> : null}
        {item.kind === "review" && (
          <blockquote className="mt-2 border-l-2 border-terracotta/40 pl-3 font-serif leading-relaxed text-ink">
            <p className="line-clamp-4 whitespace-pre-line">{item.body}</p>
          </blockquote>
        )}
      </div>
    </article>
  );
}

// ID-16 / ID-30: Lesegemeinschaft – Aktivitäten gefolgter Leser, Verbindungen und ähnliche Leser
export default async function ReadersPage() {
  const [user, { t, locale }] = await Promise.all([requireUser(), getI18n()]);
  const [following, activity, similarReaders] = await Promise.all([
    getFollowing(user.id),
    getFollowingActivity(user.id),
    getSimilarReaders(user.id),
  ]);

  return (
    <div className="mx-auto max-w-[1040px] px-4 pt-10">
      <div className="motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">{t.readers.kicker}</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">{t.readers.title}</h1>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_320px]">
        <section aria-labelledby="activity" className="min-w-0 motion-safe:animate-fade-up">
          <h2 id="activity" className="ornament-heading">
            {t.readers.activityHeading}
          </h2>
          {activity.length > 0 ? (
            <ol className="space-y-3">
              {activity.map((item, i) => (
                <li
                  key={`${item.kind}-${item.id}`}
                  className="motion-safe:animate-fade-up"
                  style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
                >
                  <ActivityItem item={item} t={t} locale={locale} />
                </li>
              ))}
            </ol>
          ) : (
            <div>
              <p className="px-3 pb-4 font-hand text-xl text-tan">
                {following.length === 0 ? t.readers.noFollowing : t.readers.noNews}
              </p>
              <div className="shelf-plank" aria-hidden />
            </div>
          )}
        </section>

        <aside className="space-y-10 motion-safe:animate-fade-up" style={{ animationDelay: "120ms" }}>
          <section aria-labelledby="following">
            <h2 id="following" className="ornament-heading">
              {t.readers.followingHeading}
            </h2>
            {following.length > 0 ? (
              <ul className="paper divide-y divide-dashed divide-ink/20 px-4">
                {following.map((reader) => (
                  <li key={reader.id} className="flex items-center gap-3 py-3">
                    <Avatar src={reader.avatarUrl} size={40} alt="" />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/u/${reader.username}`}
                        className="block truncate font-semibold text-ink hover:text-terracotta-deep"
                      >
                        {reader.username}
                      </Link>
                      {reader.currentlyReading ? (
                        <p className="truncate text-xs text-ink-soft">
                          {t.readers.readingNow}{" "}
                          <Link href={`/book/${reader.currentlyReading.olid}`} className="italic hover:text-terracotta-deep">
                            {reader.currentlyReading.title}
                          </Link>
                        </p>
                      ) : (
                        <p className="text-xs text-ink-soft">{t.readers.readingNothing}</p>
                      )}
                    </div>
                    <FollowButton username={reader.username} following />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="paper p-5 text-sm leading-relaxed text-ink-soft">{t.readers.followHint}</p>
            )}
          </section>

          <section aria-labelledby="similar">
            <h2 id="similar" className="ornament-heading">
              {t.readers.similar}
            </h2>
            <SimilarReaders readers={similarReaders} locale={locale} />
          </section>
        </aside>
      </div>
    </div>
  );
}
