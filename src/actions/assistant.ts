"use server";

import { z } from "zod";
import type { Dictionary } from "@/i18n";
import { getActionI18n } from "@/i18n/action";
import {
  ASSISTANT_DAILY_LIMIT,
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
const historySchema = (m: Dictionary["assistant"]) =>
  z
    .array(
      z.discriminatedUnion("role", [
        z.object({
          role: z.literal("user"),
          content: z
            .string()
            .trim()
            .min(1, m.emptyQuestion)
            .max(ASSISTANT_MAX_MESSAGE_LENGTH, m.tooLong(ASSISTANT_MAX_MESSAGE_LENGTH)),
        }),
        z.object({ role: z.literal("assistant"), content: z.string().max(12000) }),
      ]),
    )
    .min(1, m.emptyQuestion)
    .max(40)
    .refine((turns) => turns.at(-1)?.role === "user", m.emptyQuestion);

// ID-31: Frage an den KI-Assistenten stellen. Chats werden nicht gespeichert.
export async function askAssistant(history: unknown): Promise<AssistantReply> {
  const { t } = await getActionI18n();
  const user = await getCurrentUser();
  if (!user) return { error: t.assistant.loginRequired };

  if (!isAssistantAvailable()) return { error: t.assistant.errors.unavailable };

  const parsed = historySchema(t.assistant).safeParse(history);
  if (!parsed.success) {
    // Fehler zur letzten Frage bevorzugen (z. B. zu lang), sonst allgemeiner Hinweis
    const issue = parsed.error.issues.find((i) => i.path.at(-1) === "content") ?? parsed.error.issues[0];
    const known = [t.assistant.emptyQuestion, t.assistant.tooLong(ASSISTANT_MAX_MESSAGE_LENGTH)].includes(issue.message);
    return { error: known ? issue.message : t.assistant.invalidRequest };
  }

  const used = await consumeQuota(user.id);
  if (used > ASSISTANT_DAILY_LIMIT) {
    return {
      error: t.assistant.limitReached(ASSISTANT_DAILY_LIMIT),
      remaining: 0,
    };
  }

  const libraryContext = await loadLibraryContext(user.id);
  const result = await generateAnswer(parsed.data, libraryContext, t.assistant.errors);
  if (!result.ok) {
    if (result.refused) return { error: result.error, remaining: remainingFrom(used) };
    // Technischer Fehler ohne Antwort: Anfrage nicht anrechnen
    await releaseQuota(user.id);
    return { error: result.error, remaining: remainingFrom(used - 1) };
  }

  return { answer: result.answer, remaining: remainingFrom(used) };
}
