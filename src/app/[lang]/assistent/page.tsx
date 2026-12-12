import type { Metadata } from "next";
import Link from "next/link";
import { AssistantChat } from "@/components/AssistantChat";
import {
  ASSISTANT_DAILY_LIMIT,
  ASSISTANT_MAX_MESSAGE_LENGTH,
  getRemainingRequests,
  isAssistantAvailable,
} from "@/lib/assistant";
import { getI18n } from "@/i18n/server";
import { requireUser } from "@/lib/dal";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.assistant.metaTitle };
}

// ID-31: KI-Assistent für Buchfragen und persönliche Empfehlungen – derselbe Chat wie im schwebenden
// Fenster, hier als ganze Seite. Der Verlauf ist mit dem Fenster geteilt (gleicher Store im Browser).
export default async function AssistantPage() {
  const [user, { t }] = await Promise.all([requireUser(), getI18n()]);
  const available = isAssistantAvailable();
  const remaining = available ? await getRemainingRequests(user.id) : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8">
      <div className="motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">{t.assistant.kicker}</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">
          {t.assistant.title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-sand">
          {t.assistant.intro} {available && t.assistant.widget.pagePrompt}
        </p>
      </div>

      {available ? (
        // Feste Höhe: Die Seite wächst nicht mit den Nachrichten, nur der Verlauf darin scrollt
        <section
          className="paper mt-6 flex h-[min(44rem,calc(100dvh-15rem))] min-h-[26rem] flex-col overflow-hidden motion-safe:animate-fade-up"
          style={{ animationDelay: "80ms" }}
        >
          <AssistantChat
            owner={user.id}
            variant="page"
            initialRemaining={remaining}
            dailyLimit={ASSISTANT_DAILY_LIMIT}
            maxLength={ASSISTANT_MAX_MESSAGE_LENGTH}
          />
        </section>
      ) : (
        <>
          <section className="paper mt-8 p-5 motion-safe:animate-fade-up sm:p-7" style={{ animationDelay: "80ms" }}>
            <div role="status" className="py-6 text-center">
              <h2 className="font-serif text-xl font-semibold text-ink">{t.assistant.unavailableTitle}</h2>
              <p className="mt-2 text-sm text-ink-soft">
                {t.assistant.unavailableBefore}{" "}
                <Link href="/library" className="font-semibold text-terracotta-deep underline underline-offset-2">
                  {t.assistant.libraryLink}
                </Link>{" "}
                {t.assistant.unavailableAfter}
              </p>
            </div>
          </section>
          <p className="mt-4 text-xs text-tan">
            {t.assistant.privacyBefore}{" "}
            <Link href="/datenschutz#ki-assistent" className="underline underline-offset-2 hover:text-sand">
              {t.assistant.privacyLink}
            </Link>
            {t.assistant.privacyAfter}
          </p>
        </>
      )}
    </div>
  );
}
