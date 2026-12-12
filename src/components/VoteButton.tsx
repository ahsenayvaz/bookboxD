"use client";

import { useOptimistic, useState, useTransition } from "react";
import { voteForBook, withdrawVote, type VoteResult } from "@/actions/community";
import { useI18n } from "@/i18n/client";

type Props = {
  olid: string;
  title: string;
  /** Buch, dem der Nutzer in diesem Monat bereits seine Stimme gegeben hat */
  votedOlid: string | null;
  votedTitle: string | null;
  /** Kleine Variante für die Rangliste */
  compact?: boolean;
};

// ID-27: Stimme für das Buch des Monats abgeben, verschieben oder zurückziehen
export function VoteButton({ olid, title, votedOlid, votedTitle, compact = false }: Props) {
  const [current, setCurrent] = useOptimistic(votedOlid);
  const [result, setResult] = useState<VoteResult>({});
  const [pending, startTransition] = useTransition();
  const { t } = useI18n();
  const votedHere = current === olid;
  const votedElsewhere = current !== null && !votedHere;

  function toggle() {
    startTransition(async () => {
      setCurrent(votedHere ? null : olid);
      setResult(votedHere ? await withdrawVote() : await voteForBook(olid));
    });
  }

  const label = votedHere ? t.vote.withdraw : votedElsewhere ? t.vote.move : t.vote.vote;
  const message = result.error ? <span className="font-medium text-error">{result.error}</span> : result.success;

  if (compact) {
    return (
      <div className="flex flex-col items-end">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={votedHere}
          aria-label={votedHere ? t.vote.withdrawFor(title) : t.vote.voteFor(title)}
          aria-busy={pending}
          className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold ring-1 transition-colors ${
            votedHere
              ? "bg-ember/20 text-cream ring-ember/60 hover:bg-ember/10"
              : "text-sand ring-line hover:bg-bark hover:text-cream"
          }`}
        >
          {votedHere ? (
            <>
              <span aria-hidden className="inline-block motion-safe:animate-pop">
                ✓
              </span>{" "}
              {t.vote.yourVote}
            </>
          ) : (
            t.vote.voteShort
          )}
        </button>
        <p className="sr-only" aria-live="polite">
          {result.error ?? result.success}
        </p>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={votedHere}
        aria-busy={pending}
        className={`w-full ${votedHere || votedElsewhere ? "btn-ghost" : "btn-primary"}`}
      >
        {votedHere && (
          <span aria-hidden className="inline-block text-ember motion-safe:animate-pop">
            ✓
          </span>
        )}
        {label}
      </button>
      <p className="mt-2 min-h-5 text-xs leading-relaxed text-tan" aria-live="polite">
        {message ??
          (votedHere
            ? t.vote.hasYourVote
            : votedElsewhere && votedTitle
              ? t.vote.votedFor(votedTitle)
              : t.vote.onePerMonth)}
      </p>
    </div>
  );
}
