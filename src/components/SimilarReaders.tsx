import Link from "next/link";
import type { SimilarReader } from "@/lib/social";
import { Avatar } from "./Avatar";
import { FollowButton } from "./FollowButton";

// ID-30: Leser mit ähnlichem Geschmack – gemeinsam gelesene Bücher und ein paar gemeinsame Titel
export function SimilarReaders({ readers, layout = "list" }: { readers: SimilarReader[]; layout?: "list" | "grid" }) {
  if (readers.length === 0) {
    return (
      <p className="paper p-5 text-sm leading-relaxed text-ink-soft">
        Noch keine Vorschläge. Markiere Bücher als „Gelesen“ – dann zeigen wir dir Leser, die dieselben Bücher
        mögen.
      </p>
    );
  }

  return (
    <ul className={layout === "grid" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"}>
      {readers.map((reader, i) => (
        <li
          key={reader.id}
          className="paper flex flex-col gap-3 p-4 motion-safe:animate-fade-up"
          style={{ animationDelay: `${i * 60}ms` }}
        >
          <div className="flex items-center gap-3">
            <Avatar src={reader.avatarUrl} size={44} alt="" />
            <div className="min-w-0 flex-1">
              <Link
                href={`/u/${reader.username}`}
                className="block truncate font-serif text-lg font-semibold text-ink hover:text-terracotta-deep"
              >
                {reader.username}
              </Link>
              <p className="text-xs text-ink-soft">
                <span className="font-semibold text-terracotta-deep tabular-nums">{reader.sharedCount}</span>{" "}
                {reader.sharedCount === 1 ? "gemeinsames Buch" : "gemeinsame Bücher"}
              </p>
            </div>
          </div>

          {reader.sharedBooks.length > 0 && (
            <p className="text-xs leading-relaxed text-ink-soft">
              <span className="sr-only">Gemeinsam gelesen: </span>
              {reader.sharedBooks.map((book, j) => (
                <span key={book.olid}>
                  {j > 0 && " · "}
                  <Link href={`/book/${book.olid}`} className="italic hover:text-terracotta-deep">
                    {book.title}
                  </Link>
                </span>
              ))}
              {reader.sharedCount > reader.sharedBooks.length && (
                <> und {reader.sharedCount - reader.sharedBooks.length} weitere</>
              )}
            </p>
          )}

          <div className="mt-auto">
            <FollowButton username={reader.username} following={false} />
          </div>
        </li>
      ))}
    </ul>
  );
}
