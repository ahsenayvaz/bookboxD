import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { BookCover } from "@/components/BookCover";
import { FollowButton } from "@/components/FollowButton";
import { SimilarReaders } from "@/components/SimilarReaders";
import { Stars } from "@/components/Stars";
import { requireUser } from "@/lib/dal";
import { type Activity, getFollowing, getFollowingActivity, getSimilarReaders } from "@/lib/social";

export const metadata: Metadata = { title: "Leser" };

const DATE = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Istanbul",
});

function ActivityItem({ item }: { item: Activity }) {
  const { user, book } = item;
  return (
    <article className="paper flex gap-4 p-4">
      <Link href={`/book/${book.olid}`} className="w-14 shrink-0 sm:w-16" tabIndex={-1} aria-hidden>
        <BookCover coverId={book.coverId} title={book.title} size="M" sizes="64px" />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
          <Avatar src={user.avatarUrl} size={24} alt="" />
          <Link href={`/u/${user.username}`} className="font-semibold text-ink hover:text-terracotta-deep">
            {user.username}
          </Link>
          <span>{item.kind === "finished" ? "hat ein Buch zu Ende gelesen" : "hat eine Rezension veröffentlicht"}</span>
          <span aria-hidden>·</span>
          <time dateTime={item.date.toISOString()} className="text-xs">
            {DATE.format(item.date)}
          </time>
        </p>
        <Link
          href={`/book/${book.olid}`}
          className="mt-1.5 line-clamp-2 font-serif text-lg leading-snug font-semibold text-ink hover:text-terracotta-deep"
        >
          {book.title}
        </Link>
        {book.authors.length > 0 && <p className="truncate text-sm text-ink-soft">{book.authors.join(", ")}</p>}

        {item.kind === "finished" && item.rating ? <Stars value={item.rating} className="mt-2 text-sm" /> : null}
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
  const user = await requireUser();
  const [following, activity, similarReaders] = await Promise.all([
    getFollowing(user.id),
    getFollowingActivity(user.id),
    getSimilarReaders(user.id),
  ]);

  return (
    <div className="mx-auto max-w-[1040px] px-4 pt-10">
      <div className="motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">Deine Lesegemeinschaft</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">Leser</h1>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_320px]">
        <section aria-labelledby="activity" className="min-w-0 motion-safe:animate-fade-up">
          <h2 id="activity" className="ornament-heading">
            Neues von Leuten, denen du folgst
          </h2>
          {activity.length > 0 ? (
            <ol className="space-y-3">
              {activity.map((item, i) => (
                <li
                  key={`${item.kind}-${item.id}`}
                  className="motion-safe:animate-fade-up"
                  style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
                >
                  <ActivityItem item={item} />
                </li>
              ))}
            </ol>
          ) : (
            <div>
              <p className="px-3 pb-4 font-hand text-xl text-tan">
                {following.length === 0
                  ? "Du folgst noch niemandem – schau bei den ähnlichen Lesern vorbei."
                  : "Noch keine Neuigkeiten. Sobald jemand ein Buch beendet oder rezensiert, steht es hier."}
              </p>
              <div className="shelf-plank" aria-hidden />
            </div>
          )}
        </section>

        <aside className="space-y-10 motion-safe:animate-fade-up" style={{ animationDelay: "120ms" }}>
          <section aria-labelledby="following">
            <h2 id="following" className="ornament-heading">
              Leute, denen du folgst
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
                          liest gerade{" "}
                          <Link href={`/book/${reader.currentlyReading.olid}`} className="italic hover:text-terracotta-deep">
                            {reader.currentlyReading.title}
                          </Link>
                        </p>
                      ) : (
                        <p className="text-xs text-ink-soft">liest gerade nichts</p>
                      )}
                    </div>
                    <FollowButton username={reader.username} following />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="paper p-5 text-sm leading-relaxed text-ink-soft">
                Folge anderen Lesern, um zu sehen, was sie gerade lesen und rezensieren.
              </p>
            )}
          </section>

          <section aria-labelledby="similar">
            <h2 id="similar" className="ornament-heading">
              Ähnliche Leser
            </h2>
            <SimilarReaders readers={similarReaders} />
          </section>
        </aside>
      </div>
    </div>
  );
}
