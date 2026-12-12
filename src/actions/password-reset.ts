"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { Dictionary } from "@/i18n";
import { getActionI18n } from "@/i18n/action";
import { prisma } from "@/lib/db";
import { sendPasswordResetMail } from "@/lib/mail";
import { hashPassword } from "@/lib/password";
import {
  createResetToken,
  findValidResetToken,
  getAppOrigin,
  RESET_PATH,
  RESET_TOKEN_TTL_MINUTES,
} from "@/lib/password-reset";
import { deleteSession } from "@/lib/session";
import { type FormState, makePasswordSchema } from "@/lib/validation";

const emailSchema = (m: Dictionary["validation"]) => z.string().trim().toLowerCase().pipe(z.email(m.email));

/**
 * „Passwort vergessen“: Die Antwort ist immer dieselbe neutrale Meldung – egal, ob es das Konto gibt,
 * ob das Stundenlimit erreicht ist oder der Versand klappt. Nachschlagen, Token anlegen und Versand
 * laufen erst nach der Antwort (after), damit auch die Antwortzeit nichts über das Konto verrät.
 */
export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const { t } = await getActionI18n();
  const parsed = emailSchema(t.validation).safeParse(values.email);
  if (!parsed.success) {
    return { fieldErrors: { email: parsed.error.issues.map((issue) => issue.message) }, values };
  }

  const email = parsed.data;
  const origin = await getAppOrigin();

  after(async () => {
    try {
      await sendResetLinkIfAllowed(email, origin, t);
    } catch (error) {
      console.error(
        "[BookBoxD] Passwort-Reset-Anfrage fehlgeschlagen:",
        error instanceof Error ? error.message : error,
      );
    }
  });

  return { success: t.actions.resetLinkSent };
}

async function sendResetLinkIfAllowed(email: string, origin: string | null, t: Dictionary) {
  if (!origin) {
    console.error("[BookBoxD] Passwort-Reset: Basis-URL unbekannt – bitte APP_URL setzen.");
    return;
  }

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, username: true } });
  if (!user) return;

  const token = await createResetToken(user.id);
  if (!token) return; // Stundenlimit erreicht

  await sendPasswordResetMail({
    to: email,
    username: user.username,
    link: `${origin}${RESET_PATH}?token=${encodeURIComponent(token)}`,
    expiresInMinutes: RESET_TOKEN_TTL_MINUTES,
    t,
  });
}

const resetSchema = (m: Dictionary["validation"]) =>
  z
    .object({ password: makePasswordSchema(m), confirmPassword: z.string() })
    .refine((data) => data.password === data.confirmPassword, {
      error: m.passwordMismatch,
      path: ["confirmPassword"],
    });

class ResetTokenInvalid extends Error {}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const { t } = await getActionI18n();
  const token = String(formData.get("token") ?? "");
  const parsed = resetSchema(t.validation).safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const record = await findValidResetToken(token);
  if (!record) return { error: t.actions.resetLinkInvalid };

  const passwordHash = await hashPassword(parsed.data.password);
  const now = new Date();

  try {
    await prisma.$transaction(async (tx) => {
      // Bedingt als benutzt markieren: Zwei gleichzeitige Absendungen können das Token nicht doppelt verwenden
      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (count !== 1) throw new ResetTokenInvalid();

      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.passwordResetToken.deleteMany({ where: { userId: record.userId, id: { not: record.id } } });
    });
  } catch (error) {
    if (error instanceof ResetTokenInvalid) return { error: t.actions.resetLinkInvalid };
    throw error;
  }

  // Sitzung in diesem Browser beenden – angemeldet wird ab jetzt mit dem neuen Passwort.
  // Andere Sitzungen bleiben bis zu ihrem Ablauf gültig (zustandslose JWT-Cookies, siehe lib/session.ts).
  await deleteSession();
  redirect("/login?reset=1");
}
