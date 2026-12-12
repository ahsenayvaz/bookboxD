import { DEFAULT_LOCALE, dictionaries, formatWeekday, type Locale } from "@/i18n";
import type { ChallengeInfo, StreakInfo } from "@/lib/stats";
import { ChallengeForm } from "./ChallengeForm";
import { ProgressBar } from "./ProgressBar";

// ID-22 / ID-20: Reading Challenge mit Fortschrittsbalken
type Props<T> = { isOwn: boolean; locale?: Locale } & T;

export function ChallengeCard({ challenge, isOwn, locale = DEFAULT_LOCALE }: Props<{ challenge: ChallengeInfo }>) {
  const t = dictionaries[locale];
  const { year, goal, read, expected } = challenge;
  const diff = read - expected;

  return (
    <div className="paper relative overflow-hidden p-6">
      <p className="font-hand text-xl leading-none text-terracotta-deep">{t.challenge.kicker}</p>
      <h3 className="mt-1 font-serif text-2xl font-semibold text-ink">{t.challenge.title(year)}</h3>

      {goal ? (
        <div className="mt-4">
          <p className="flex items-baseline gap-2">
            <span className="font-serif text-4xl font-semibold text-ink tabular-nums">{read}</span>
            <span className="text-ink-soft">{t.challenge.readOf(goal)}</span>
          </p>
          <ProgressBar value={read} max={goal} marker={expected} label={t.challenge.title(year)} className="mt-3" />
          <p className="mt-2 text-xs text-ink-soft">
            {read >= goal ? (
              <span className="font-semibold text-[#4c5a26]">{t.challenge.reached}</span>
            ) : diff > 0 ? (
              <>
                <span className="font-semibold text-[#4c5a26]">{t.challenge.ahead(diff)}</span>
                {t.challenge.aheadSuffix}
              </>
            ) : diff < 0 ? (
              <>
                <span className="font-semibold text-terracotta-deep">{t.challenge.behind(-diff)}</span>{" "}
                {t.challenge.behindSuffix(goal - read)}
              </>
            ) : (
              <>{t.challenge.onTrack(goal - read)}</>
            )}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          {isOwn ? t.challenge.ownEmpty : t.challenge.otherEmpty}
          {read > 0 && (
            <>
              {" "}
              {t.challenge.soFar(read)}
            </>
          )}
        </p>
      )}

      {isOwn && (
        <div className="mt-5 border-t border-dashed border-ink/20 pt-4">
          <ChallengeForm year={year} goal={goal} />
        </div>
      )}
    </div>
  );
}

// ID-21: Lese-Streak – aktuelle und längste Serie, dazu die letzten sieben Tage
export function StreakCard({ streak, isOwn, locale = DEFAULT_LOCALE }: Props<{ streak: StreakInfo }>) {
  const t = dictionaries[locale];
  return (
    <div className="paper relative overflow-hidden p-6">
      <p className="font-hand text-xl leading-none text-terracotta-deep">{t.streak.kicker}</p>
      <div className="mt-2 flex items-end gap-6">
        <div>
          <p className="flex items-baseline gap-2">
            <svg
              viewBox="0 0 24 24"
              aria-hidden
              className={`h-8 w-8 self-center ${streak.current > 0 ? "text-ember motion-safe:animate-glow" : "text-ink/25"}`}
              fill="currentColor"
            >
              <path d="M12 22c-4.4 0-7.5-2.9-7.5-6.8 0-4.4 3.9-6.1 3.9-10.7 2.8 1.7 3.4 4 3.4 5.7 1.1-1.1 1.7-2.8 1.7-3.9 2.8 2.2 4.5 5.6 4.5 8.9 0 3.9-2.8 6.8-6 6.8z" />
            </svg>
            <span className="font-serif text-4xl font-semibold text-ink tabular-nums">{streak.current}</span>
            <span className="text-ink-soft">{t.streak.inARow(streak.current)}</span>
          </p>
        </div>
        <p className="mb-1 ml-auto text-right text-xs text-ink-soft">
          {t.streak.record}
          <span className="block font-serif text-xl font-semibold text-ink tabular-nums">
            {t.streak.days(streak.longest)}
          </span>
        </p>
      </div>

      <ol className="mt-4 grid grid-cols-7 gap-1.5" aria-label={t.streak.weekLabel}>
        {streak.week.map(({ day, read }) => (
          <li key={day} className="flex flex-col items-center gap-1">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] ${
                read
                  ? "bg-gradient-to-b from-ember to-terracotta text-on-accent shadow-[0_0_10px_rgb(240_160_75/0.5)]"
                  : "border border-dashed border-ink/25 text-transparent"
              }`}
            >
              {read ? "✓" : "·"}
            </span>
            <span className="text-[10px] text-ink-soft">{formatWeekday(day, locale)}</span>
            <span className="sr-only">{read ? t.streak.read : t.streak.notRead}</span>
          </li>
        ))}
      </ol>

      {isOwn && (
        <p className="mt-4 border-t border-dashed border-ink/20 pt-3 text-xs leading-relaxed text-ink-soft">
          {streak.readToday
            ? t.streak.readToday
            : streak.current > 0
              ? t.streak.keepGoing
              : t.streak.start}
        </p>
      )}
    </div>
  );
}
