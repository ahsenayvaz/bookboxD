import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, sendResetMailMock, deleteSessionMock, redirectMock, afterCallbacks, requestHeaders, cookieJar } =
  vi.hoisted(() => {
    class RedirectError extends Error {
      constructor(public destination: string) {
        super(`NEXT_REDIRECT:${destination}`);
      }
    }
    const prismaMock = {
      user: { findUnique: vi.fn(), update: vi.fn() },
      passwordResetToken: {
        count: vi.fn(),
        create: vi.fn(),
        deleteMany: vi.fn(),
        updateMany: vi.fn(),
        findUnique: vi.fn(),
      },
      // Array-Form: Operationen sind bereits aufgerufen; interaktive Form: der Mock dient als tx
      $transaction: vi.fn(),
    };
    return {
      prismaMock,
      sendResetMailMock: vi.fn(),
      deleteSessionMock: vi.fn(),
      redirectMock: vi.fn((dest: string) => {
        throw new RedirectError(dest);
      }),
      afterCallbacks: [] as (() => Promise<void>)[],
      requestHeaders: new Map<string, string>(),
      cookieJar: new Map<string, string>(),
    };
  });

vi.mock("next/navigation", () => ({
  redirect: (dest: string) => redirectMock(dest),
}));

vi.mock("next/server", () => ({
  after: (callback: () => Promise<void>) => {
    afterCallbacks.push(callback);
  },
}));

vi.mock("next/headers", () => ({
  headers: async () => ({ get: (name: string) => requestHeaders.get(name) ?? null }),
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

vi.mock("@/lib/mail", () => ({
  sendPasswordResetMail: (...args: unknown[]) => sendResetMailMock(...args),
}));

vi.mock("@/lib/session", () => ({
  deleteSession: (...args: unknown[]) => deleteSessionMock(...args),
}));

import { requestPasswordReset, resetPassword } from "@/actions/password-reset";
import { en } from "@/i18n/en";
import {
  generateResetToken,
  getAppOrigin,
  hashResetToken,
  RESET_MAX_PER_HOUR,
  RESET_TOKEN_TTL_MINUTES,
} from "@/lib/password-reset";

const NEUTRAL_DE = "Falls ein Konto mit dieser E-Mail existiert, haben wir dir einen Link geschickt.";
const INVALID_DE = "Dieser Link ist ungültig oder abgelaufen. Fordere bitte einen neuen an.";
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

function makeFormData(entries: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

async function runAfterCallbacks() {
  for (const callback of afterCallbacks.splice(0)) await callback();
}

beforeEach(() => {
  afterCallbacks.length = 0;
  requestHeaders.clear();
  requestHeaders.set("host", "localhost:3000");
  cookieJar.clear();
  vi.stubEnv("APP_URL", "");

  prismaMock.$transaction.mockImplementation(async (arg: unknown) =>
    typeof arg === "function" ? arg(prismaMock) : Promise.all(arg as unknown[]),
  );
  prismaMock.passwordResetToken.count.mockResolvedValue(0);
  prismaMock.passwordResetToken.create.mockResolvedValue({ id: "tok_new" });
  prismaMock.passwordResetToken.deleteMany.mockResolvedValue({ count: 0 });
  prismaMock.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.user.update.mockResolvedValue({ id: "u1" });
  sendResetMailMock.mockResolvedValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("requestPasswordReset (Passwort vergessen)", () => {
  it("prüft die E-Mail-Adresse und schickt bei ungültiger Eingabe nichts", async () => {
    const state = await requestPasswordReset(undefined, makeFormData({ email: "keine-email" }));

    expect(state?.fieldErrors?.email).toEqual(["Bitte gib eine gültige E-Mail-Adresse ein."]);
    expect(state?.values).toEqual({ email: "keine-email" });
    expect(afterCallbacks).toHaveLength(0);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("antwortet bei unbekannter E-Mail neutral und verschickt keine E-Mail", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(null);

    const state = await requestPasswordReset(undefined, makeFormData({ email: "Niemand@Example.com" }));
    expect(state).toEqual({ success: NEUTRAL_DE });

    await runAfterCallbacks();
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { email: "niemand@example.com" },
      select: { id: true, username: true },
    });
    expect(prismaMock.passwordResetToken.create).not.toHaveBeenCalled();
    expect(sendResetMailMock).not.toHaveBeenCalled();
  });

  it("schlägt das Konto erst nach der Antwort nach (gleiche Antwortzeit für alle Adressen)", async () => {
    const state = await requestPasswordReset(undefined, makeFormData({ email: "leser@example.com" }));

    expect(state).toEqual({ success: NEUTRAL_DE });
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
    expect(afterCallbacks).toHaveLength(1);
  });

  it("speichert für ein bestehendes Konto nur den Hash des Tokens und verschickt den Link", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: "u1", username: "leserin" });
    const before = Date.now();

    const state = await requestPasswordReset(undefined, makeFormData({ email: "leserin@example.com" }));
    expect(state).toEqual({ success: NEUTRAL_DE });
    await runAfterCallbacks();

    expect(sendResetMailMock).toHaveBeenCalledTimes(1);
    const mail = sendResetMailMock.mock.calls[0][0];
    expect(mail.to).toBe("leserin@example.com");
    expect(mail.username).toBe("leserin");
    expect(mail.expiresInMinutes).toBe(RESET_TOKEN_TTL_MINUTES);
    expect(mail.t.mail.passwordReset.subject).toBe("Neues Passwort für BookBoxD");

    const link = new URL(mail.link);
    expect(link.origin).toBe("http://localhost:3000");
    expect(link.pathname).toBe("/passwort-zuruecksetzen");
    const token = link.searchParams.get("token")!;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    // Nur der SHA-256-Hash landet in der Datenbank, nie der Klartext
    const created = prismaMock.passwordResetToken.create.mock.calls[0][0].data;
    expect(created.userId).toBe("u1");
    expect(created.tokenHash).toBe(sha256(token));
    expect(created.tokenHash).not.toContain(token);
    const ttl = created.expiresAt.getTime() - before;
    expect(ttl).toBeGreaterThanOrEqual(RESET_TOKEN_TTL_MINUTES * 60_000 - 1000);
    expect(ttl).toBeLessThanOrEqual(RESET_TOKEN_TTL_MINUTES * 60_000 + 1000);

    // Ältere, noch gültige Links desselben Nutzers werden ungültig
    expect(prismaMock.passwordResetToken.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", usedAt: null, expiresAt: { gt: expect.any(Date) } },
      data: { expiresAt: expect.any(Date) },
    });
    expect(prismaMock.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1", createdAt: { lt: expect.any(Date) } },
    });
  });

  it("verschickt höchstens drei E-Mails pro Stunde und antwortet trotzdem neutral", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: "u1", username: "leserin" });
    prismaMock.passwordResetToken.count.mockResolvedValueOnce(RESET_MAX_PER_HOUR);

    const state = await requestPasswordReset(undefined, makeFormData({ email: "leserin@example.com" }));
    expect(state).toEqual({ success: NEUTRAL_DE });
    await runAfterCallbacks();

    const where = prismaMock.passwordResetToken.count.mock.calls[0][0].where;
    expect(where.userId).toBe("u1");
    const windowMs = Date.now() - where.createdAt.gte.getTime();
    expect(windowMs).toBeGreaterThanOrEqual(60 * 60_000 - 1000);
    expect(windowMs).toBeLessThanOrEqual(60 * 60_000 + 1000);
    expect(prismaMock.passwordResetToken.create).not.toHaveBeenCalled();
    expect(sendResetMailMock).not.toHaveBeenCalled();
  });

  it("verwendet APP_URL für den Link, wenn gesetzt", async () => {
    vi.stubEnv("APP_URL", "https://bookboxd.example/");
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: "u1", username: "leserin" });

    await requestPasswordReset(undefined, makeFormData({ email: "leserin@example.com" }));
    await runAfterCallbacks();

    expect(sendResetMailMock.mock.calls[0][0].link).toMatch(
      /^https:\/\/bookboxd\.example\/passwort-zuruecksetzen\?token=[A-Za-z0-9_-]{43}$/,
    );
  });

  it("antwortet und schreibt die E-Mail in der Sprache der Oberfläche", async () => {
    cookieJar.set("bbd_locale", "en");
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: "u1", username: "reader" });

    const state = await requestPasswordReset(undefined, makeFormData({ email: "reader@example.com" }));
    expect(state).toEqual({ success: en.actions.resetLinkSent });
    await runAfterCallbacks();

    expect(sendResetMailMock.mock.calls[0][0].t.mail.passwordReset.subject).toBe("Reset your BookBoxD password");
  });

  it("protokolliert Fehler im Hintergrund nur, ohne die Antwort zu ändern", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    prismaMock.user.findUnique.mockRejectedValueOnce(new Error("DB weg"));

    const state = await requestPasswordReset(undefined, makeFormData({ email: "leserin@example.com" }));
    expect(state).toEqual({ success: NEUTRAL_DE });
    await expect(runAfterCallbacks()).resolves.toBeUndefined();

    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("Passwort-Reset"), "DB weg");
  });

  it("schickt nichts, wenn sich keine Basis-URL ermitteln lässt", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    requestHeaders.set("host", "evil.example/<script>");

    const state = await requestPasswordReset(undefined, makeFormData({ email: "leserin@example.com" }));
    expect(state).toEqual({ success: NEUTRAL_DE });
    await runAfterCallbacks();

    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
    expect(sendResetMailMock).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("APP_URL"));
  });
});

describe("resetPassword (neues Passwort festlegen)", () => {
  const token = generateResetToken().token;
  const validRecord = () => ({
    id: "tok1",
    userId: "u1",
    expiresAt: new Date(Date.now() + 10 * 60_000),
    usedAt: null,
  });
  const form = (password: string, confirmPassword = password, t = token) =>
    makeFormData({ token: t, password, confirmPassword });

  it("lehnt nicht übereinstimmende Passwörter ab", async () => {
    const state = await resetPassword(undefined, form("NeuesPasswort1", "AnderesPasswort1"));

    expect(state?.fieldErrors?.confirmPassword).toEqual(["Die Passwörter stimmen nicht überein."]);
    expect(prismaMock.passwordResetToken.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("lehnt zu kurze und zu lange Passwörter ab", async () => {
    const short = await resetPassword(undefined, form("kurz"));
    expect(short?.fieldErrors?.password).toEqual(["Das Passwort muss mindestens 8 Zeichen lang sein."]);

    const long = await resetPassword(undefined, form("x".repeat(73)));
    expect(long?.fieldErrors?.password).toEqual(["Das Passwort darf höchstens 72 Zeichen lang sein."]);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("lehnt ein Token im falschen Format ohne Datenbankabfrage ab", async () => {
    const state = await resetPassword(undefined, form("NeuesPasswort1", "NeuesPasswort1", "abc"));

    expect(state).toEqual({ error: INVALID_DE });
    expect(prismaMock.passwordResetToken.findUnique).not.toHaveBeenCalled();
  });

  it("lehnt unbekannte, abgelaufene und bereits benutzte Tokens ab", async () => {
    prismaMock.passwordResetToken.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...validRecord(), expiresAt: new Date(Date.now() - 1000) })
      .mockResolvedValueOnce({ ...validRecord(), usedAt: new Date() });

    for (let i = 0; i < 3; i++) {
      expect(await resetPassword(undefined, form("NeuesPasswort1"))).toEqual({ error: INVALID_DE });
    }
    expect(prismaMock.passwordResetToken.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: sha256(token) },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("setzt das Passwort, markiert das Token als benutzt und leitet mit Hinweis zur Anmeldung", async () => {
    prismaMock.passwordResetToken.findUnique.mockResolvedValueOnce(validRecord());

    await expect(resetPassword(undefined, form("NeuesPasswort1"))).rejects.toThrow(
      "NEXT_REDIRECT:/login?reset=1",
    );

    // Token nur dann als benutzt markieren, wenn es in diesem Moment noch gültig ist
    expect(prismaMock.passwordResetToken.updateMany).toHaveBeenCalledWith({
      where: { id: "tok1", usedAt: null, expiresAt: { gt: expect.any(Date) } },
      data: { usedAt: expect.any(Date) },
    });

    const update = prismaMock.user.update.mock.calls[0][0];
    expect(update.where).toEqual({ id: "u1" });
    expect(update.data.passwordHash).toMatch(/^\$2[ab]\$12\$/);
    expect(await bcrypt.compare("NeuesPasswort1", update.data.passwordHash)).toBe(true);

    expect(prismaMock.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1", id: { not: "tok1" } },
    });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(deleteSessionMock).toHaveBeenCalledTimes(1);
  });

  it("verwendet ein Token nicht doppelt, wenn es zwischenzeitlich benutzt wurde", async () => {
    prismaMock.passwordResetToken.findUnique.mockResolvedValueOnce(validRecord());
    prismaMock.passwordResetToken.updateMany.mockResolvedValueOnce({ count: 0 });

    const state = await resetPassword(undefined, form("NeuesPasswort1"));

    expect(state).toEqual({ error: INVALID_DE });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(deleteSessionMock).not.toHaveBeenCalled();
    expect(redirectMock).not.toHaveBeenCalled();
  });
});

describe("lib/password-reset", () => {
  it("erzeugt zufällige 32-Byte-Tokens (base64url) und hasht sie mit SHA-256", () => {
    const a = generateResetToken();
    const b = generateResetToken();

    expect(a.token).not.toBe(b.token);
    expect(Buffer.from(a.token, "base64url")).toHaveLength(32);
    expect(a.tokenHash).toBe(sha256(a.token));
    expect(hashResetToken(a.token)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("leitet die Basis-URL aus Host und X-Forwarded-Proto ab", async () => {
    requestHeaders.set("host", "bookboxd.example");
    requestHeaders.set("x-forwarded-proto", "https, http");
    expect(await getAppOrigin()).toBe("https://bookboxd.example");

    requestHeaders.delete("x-forwarded-proto");
    expect(await getAppOrigin()).toBe("https://bookboxd.example");

    requestHeaders.set("host", "localhost:3000");
    expect(await getAppOrigin()).toBe("http://localhost:3000");

    requestHeaders.delete("host");
    expect(await getAppOrigin()).toBeNull();
  });
});
