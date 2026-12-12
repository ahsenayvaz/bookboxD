import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { prisma } from "./db";

// „Passwort vergessen“: Der Link in der E-Mail enthält ein zufälliges Einmal-Token. In der Datenbank
// liegt nur dessen SHA-256-Hash – wer die Datenbank liest, kann damit kein Passwort zurücksetzen.

export const RESET_TOKEN_TTL_MINUTES = 30;
/** Höchstens so viele E-Mails pro Nutzer und Stunde (Schutz vor Spam an fremde Postfächer) */
export const RESET_MAX_PER_HOUR = 3;
export const RESET_PATH = "/passwort-zuruecksetzen";

const HOUR_MS = 60 * 60 * 1000;
// 32 Zufallsbytes als base64url ergeben genau 43 Zeichen
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function hashResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function generateResetToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashResetToken(token) };
}

/** Prüft ein Token aus dem Link: existiert, nicht abgelaufen, noch nicht benutzt. */
export async function findValidResetToken(token: string) {
  if (!TOKEN_PATTERN.test(token)) return null;
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) return null;
  return { id: record.id, userId: record.userId };
}

/**
 * Legt ein neues Token an, sofern das Stundenlimit nicht erreicht ist, und gibt den Klartext zurück
 * (null = Limit erreicht). Ältere, noch gültige Links desselben Nutzers werden sofort ungültig.
 * Tokens der letzten Stunde bleiben als Zähler für das Limit bestehen, ältere werden gelöscht.
 */
export async function createResetToken(userId: string): Promise<string | null> {
  const now = new Date();
  const hourAgo = new Date(now.getTime() - HOUR_MS);

  const recent = await prisma.passwordResetToken.count({ where: { userId, createdAt: { gte: hourAgo } } });
  if (recent >= RESET_MAX_PER_HOUR) return null;

  const { token, tokenHash } = generateResetToken();
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId, createdAt: { lt: hourAgo } } }),
    prisma.passwordResetToken.updateMany({
      where: { userId, usedAt: null, expiresAt: { gt: now } },
      data: { expiresAt: now },
    }),
    prisma.passwordResetToken.create({
      data: { userId, tokenHash, expiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MINUTES * 60 * 1000) },
    }),
  ]);
  return token;
}

const HOST_PATTERN = /^(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[0-9a-f:.]+\])(?::\d{1,5})?$/i;

/**
 * Basis-URL für Links in E-Mails. Bevorzugt APP_URL – in Produktion unbedingt setzen, denn den
 * Host-Header bestimmt der Absender der Anfrage. Ohne APP_URL wird die Adresse aus Host und
 * X-Forwarded-Proto abgeleitet (praktisch für die lokale Entwicklung).
 */
export async function getAppOrigin(): Promise<string | null> {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");

  const h = await headers();
  const host = h.get("host")?.trim();
  if (!host || !HOST_PATTERN.test(host)) return null;

  const forwarded = h.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
  const proto = forwarded === "http" || forwarded === "https" ? forwarded : isLocal ? "http" : "https";
  return `${proto}://${host}`;
}
