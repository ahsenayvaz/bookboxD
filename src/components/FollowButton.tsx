"use client";

import { useOptimistic, useState, useTransition } from "react";
import { followUser, unfollowUser } from "@/actions/social";
import { useI18n } from "@/i18n/client";

// ID-16: Einem Leser folgen bzw. entfolgen – sofortige Rückmeldung, Server bestätigt per refresh()
export function FollowButton({ username, following }: { username: string; following: boolean }) {
  const [current, setCurrent] = useOptimistic(following);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const { t } = useI18n();

  function toggle() {
    const next = !current;
    setError(undefined);
    startTransition(async () => {
      setCurrent(next);
      const result = await (next ? followUser : unfollowUser)(username);
      if (result.error) setError(result.error);
    });
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-busy={pending}
        aria-label={current ? t.follow.unfollowUser(username) : t.follow.followUser(username)}
        className={`${current ? "btn-ghost-ink" : "btn-primary"} px-3.5 py-1.5 text-xs`}
      >
        <svg
          // neuer key → kleine Animation beim Umschalten
          key={current ? "on" : "off"}
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5 motion-safe:animate-pop"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          {current ? <path d="M4 12.5 9.5 18 20 6.5" /> : <path d="M12 5v14M5 12h14" />}
        </svg>
        {current ? t.follow.unfollow : t.follow.follow}
        {pending && (
          <span
            aria-hidden
            className="h-3 w-3 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
          />
        )}
      </button>
      {error && (
        <span role="alert" className="text-xs font-medium text-[#9a3b20]">
          {error}
        </span>
      )}
    </span>
  );
}
