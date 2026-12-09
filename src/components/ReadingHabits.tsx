import type { ChallengeInfo, StreakInfo } from "@/lib/stats";
import { ChallengeForm } from "./ChallengeForm";
import { ProgressBar } from "./ProgressBar";

// ID-22 / ID-20: Reading Challenge mit Fortschrittsbalken
export function ChallengeCard({ challenge, isOwn }: { challenge: ChallengeInfo; isOwn: boolean }) {
  const { year, goal, read, expected } = challenge;
  const diff = read - expected;

  return (
    <div className="paper relative overflow-hidden p-6">
      <p className="font-hand text-xl leading-none text-terracotta-deep">Reading Challenge</p>
      <h3 className="mt-1 font-serif text-2xl font-semibold text-ink">Leseziel {year}</h3>

      {goal ? (
        <div className="mt-4">
          <p className="flex items-baseline gap-2">
            <span className="font-serif text-4xl font-semibold text-ink tabular-nums">{read}</span>
            <span className="text-ink-soft">
              von {goal} {goal === 1 ? "Buch" : "Büchern"} gelesen
            </span>
          </p>
          <ProgressBar value={read} max={goal} marker={expected} label={`Leseziel ${year}`} className="mt-3" />
          <p className="mt-2 text-xs text-ink-soft">
            {read >= goal ? (
              <span className="font-semibold text-[#4c5a26]">Ziel erreicht – herzlichen Glückwunsch! 🎉</span>
            ) : diff > 0 ? (
              <>
                <span className="font-semibold text-[#4c5a26]">{diff} {diff === 1 ? "Buch" : "Bücher"} voraus</span> – weiter so!
              </>
            ) : diff < 0 ? (
              <>
                <span className="font-semibold text-terracotta-deep">
                  {-diff} {diff === -1 ? "Buch" : "Bücher"} hinter dem Plan
                </span>{" "}
                – noch {goal - read} bis zum Ziel.
              </>
            ) : (
              <>Genau im Plan – noch {goal - read} bis zum Ziel.</>
            )}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          {isOwn
            ? "Lege fest, wie viele Bücher du dieses Jahr lesen möchtest – jedes Buch im Regal „Gelesen“ zählt."
            : "Für dieses Jahr wurde noch kein Leseziel festgelegt."}
          {read > 0 && (
            <>
              {" "}
              Bisher {read} {read === 1 ? "Buch" : "Bücher"} gelesen.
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

const WEEKDAY = new Intl.DateTimeFormat("de-DE", { weekday: "short", timeZone: "UTC" });

// ID-21: Lese-Streak – aktuelle und längste Serie, dazu die letzten sieben Tage
export function StreakCard({ streak, isOwn }: { streak: StreakInfo; isOwn: boolean }) {
  return (
    <div className="paper relative overflow-hidden p-6">
      <p className="font-hand text-xl leading-none text-terracotta-deep">Lese-Streak</p>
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
            <span className="text-ink-soft">{streak.current === 1 ? "Tag" : "Tage"} in Folge</span>
          </p>
        </div>
        <p className="mb-1 ml-auto text-right text-xs text-ink-soft">
          Rekord
          <span className="block font-serif text-xl font-semibold text-ink tabular-nums">
            {streak.longest} {streak.longest === 1 ? "Tag" : "Tage"}
          </span>
        </p>
      </div>

      <ol className="mt-4 grid grid-cols-7 gap-1.5" aria-label="Lesetage der letzten Woche">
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
            <span className="text-[10px] text-ink-soft">{WEEKDAY.format(new Date(`${day}T00:00:00Z`))}</span>
            <span className="sr-only">{read ? "gelesen" : "nicht gelesen"}</span>
          </li>
        ))}
      </ol>

      {isOwn && (
        <p className="mt-4 border-t border-dashed border-ink/20 pt-3 text-xs leading-relaxed text-ink-soft">
          {streak.readToday
            ? "Heute schon gelesen – dein Streak ist sicher. 📖"
            : streak.current > 0
              ? "Trag heute noch ein paar Seiten ein, damit dein Streak nicht abreißt."
              : "Trag auf der Seite eines Buches, das du gerade liest, deinen Fortschritt ein."}
        </p>
      )}
    </div>
  );
}
