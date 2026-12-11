"use server";

import { z } from "zod";
import {
  ASSISTANT_DAILY_LIMIT,
  ASSISTANT_ERRORS,
  ASSISTANT_MAX_MESSAGE_LENGTH,
  consumeQuota,
  generateAnswer,
  isAssistantAvailable,
  loadLibraryContext,
  releaseQuota,
  remainingFrom,
} from "@/lib/assistant";
import { getCurrentUser } from "@/lib/dal";

export type AssistantReply = {
  answer?: string;
  error?: string;
  /** Verbleibende Anfragen heute; fehlt, wenn unbekannt */
  remaining?: number;
};

// Der Verlauf lebt nur im Browser und wird bei jeder Frage mitgeschickt – daher streng prüfen
const historySchema = z
  .array(
    z.discriminatedUnion("role", [
      z.object({
        role: z.literal("user"),
        content: z
          .string()
          .trim()
          .min(1, "Bitte gib eine Frage ein.")
          .max(
            ASSISTANT_MAX_MESSAGE_LENGTH,
            `Deine Frage darf höchstens ${ASSISTANT_MAX_MESSAGE_LENGTH.toLocaleString("de-DE")} Zeichen lang sein.`,
          ),
      }),
      z.object({ role: z.literal("assistant"), content: z.string().max(12000) }),
    ]),
  )
  .min(1, "Bitte gib eine Frage ein.")
  .max(40)
  .refine((turns) => turns.at(-1)?.role === "user", "Bitte gib eine Frage ein.");

// ID-31: Frage an den KI-Assistenten stellen. Chats werden nicht gespeichert.
export async function askAssistant(history: unknown): Promise<AssistantReply> {
  const user = await getCurrentUser();
  if (!user) return { error: "Bitte melde dich an, um den Assistenten zu nutzen." };

  if (!isAssistantAvailable()) return { error: ASSISTANT_ERRORS.unavailable };

  const parsed = historySchema.safeParse(history);
  if (!parsed.success) {
    // Fehler zur letzten Frage bevorzugen (z. B. zu lang), sonst allgemeiner Hinweis
    const issue = parsed.error.issues.find((i) => i.path.at(-1) === "content") ?? parsed.error.issues[0];
    const known = issue.message.startsWith("Bitte") || issue.message.startsWith("Deine Frage");
    return { error: known ? issue.message : "Die Anfrage ist ungültig. Bitte lade die Seite neu." };
  }

  const used = await consumeQuota(user.id);
  if (used > ASSISTANT_DAILY_LIMIT) {
    return {
      error: `Du hast heute bereits alle ${ASSISTANT_DAILY_LIMIT} Fragen gestellt. Morgen geht es weiter!`,
      remaining: 0,
    };
  }

  const libraryContext = await loadLibraryContext(user.id);
  const result = await generateAnswer(parsed.data, libraryContext);
  if (!result.ok) {
    if (result.refused) return { error: result.error, remaining: remainingFrom(used) };
    // Technischer Fehler ohne Antwort: Anfrage nicht anrechnen
    await releaseQuota(user.id);
    return { error: result.error, remaining: remainingFrom(used - 1) };
  }

  return { answer: result.answer, remaining: remainingFrom(used) };
}
