import type { Metadata } from "next";
import Link from "next/link";
import { AssistantChat } from "@/components/AssistantChat";
import {
  ASSISTANT_DAILY_LIMIT,
  ASSISTANT_MAX_MESSAGE_LENGTH,
  getRemainingRequests,
  isAssistantAvailable,
} from "@/lib/assistant";
import { requireUser } from "@/lib/dal";

export const metadata: Metadata = { title: "KI-Assistent" };

// ID-31: KI-Assistent für Buchfragen und persönliche Empfehlungen
export default async function AssistantPage() {
  const user = await requireUser();
  const available = isAssistantAvailable();
  const remaining = available ? await getRemainingRequests(user.id) : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-10">
      <div className="motion-safe:animate-fade-up">
        <p className="font-hand text-2xl text-ember">Frag nach deinem nächsten Buch</p>
        <h1 className="font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">
          KI-Assistent
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-sand">
          Der Assistent beantwortet Fragen zu Büchern und gibt Empfehlungen, die zu deiner Bibliothek passen.
        </p>
      </div>

      <section className="paper mt-8 p-5 motion-safe:animate-fade-up sm:p-7" style={{ animationDelay: "80ms" }}>
        {available ? (
          <AssistantChat
            initialRemaining={remaining}
            dailyLimit={ASSISTANT_DAILY_LIMIT}
            maxLength={ASSISTANT_MAX_MESSAGE_LENGTH}
          />
        ) : (
          <div role="status" className="py-6 text-center">
            <h2 className="font-serif text-xl font-semibold text-ink">Assistent ist derzeit nicht verfügbar</h2>
            <p className="mt-2 text-sm text-ink-soft">
              Der KI-Assistent ist gerade nicht eingerichtet. Schau später noch einmal vorbei – deine{" "}
              <Link href="/library" className="font-semibold text-terracotta-deep underline underline-offset-2">
                Bibliothek
              </Link>{" "}
              wartet schon auf dich.
            </p>
          </div>
        )}
      </section>

      <p className="mt-4 text-xs text-tan">
        Für Antworten werden deine Frage sowie Titel, Autoren, Lesestatus und Bewertungen aus deiner Bibliothek an
        einen KI-Anbieter in den USA (OpenRouter/Google) übermittelt. Unterhaltungen speichern wir nicht. Mehr dazu in der{" "}
        <Link href="/datenschutz#ki-assistent" className="underline underline-offset-2 hover:text-sand">
          Datenschutzerklärung
        </Link>
        .
      </p>
    </div>
  );
}
