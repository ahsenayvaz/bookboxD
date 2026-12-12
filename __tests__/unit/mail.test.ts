import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { de } from "@/i18n/de";
import { en } from "@/i18n/en";

const { createTransportMock, sendMailMock } = vi.hoisted(() => {
  const sendMailMock = vi.fn();
  return { sendMailMock, createTransportMock: vi.fn(() => ({ sendMail: sendMailMock })) };
});

vi.mock("nodemailer", () => ({ createTransport: createTransportMock }));

type MailModule = typeof import("@/lib/mail");
let mail: MailModule;

const LINK = "http://localhost:3000/passwort-zuruecksetzen?token=TOKEN_abc-123_xyzTOKEN_abc-123_xyzTOKEN_ab";
const resetMail = (t = de) => ({ to: "leserin@example.com", username: "leserin", link: LINK, expiresInMinutes: 30, t });

beforeEach(async () => {
  // Der Transporter wird im Modul zwischengespeichert – für jeden Test frisch laden
  vi.resetModules();
  vi.stubEnv("SMTP_USER", "");
  vi.stubEnv("SMTP_PASS", "");
  vi.stubEnv("SMTP_FROM", "");
  sendMailMock.mockResolvedValue({ messageId: "1" });
  mail = await import("@/lib/mail");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("lib/mail ohne SMTP-Konfiguration", () => {
  it("schreibt den Link in der Entwicklung in die Server-Konsole statt zu senden", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});

    expect(mail.isMailConfigured()).toBe(false);
    expect(await mail.sendPasswordResetMail(resetMail())).toBe(false);

    expect(info).toHaveBeenCalledTimes(1);
    expect(info.mock.calls[0][0]).toMatch(/^\[BookBoxD Mail\] SMTP nicht konfiguriert/);
    expect(info.mock.calls[0][0]).toContain(LINK);
    expect(createTransportMock).not.toHaveBeenCalled();
  });

  it("protokolliert in Produktion nur einen Fehler – ohne Link oder Token", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await mail.sendPasswordResetMail(resetMail())).toBe(false);

    expect(info).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][0])).toContain("SMTP_USER/SMTP_PASS fehlen");
    expect(String(error.mock.calls[0][0])).not.toContain("TOKEN");
    expect(createTransportMock).not.toHaveBeenCalled();
  });

  it("verschickt mit sendMail nichts und meldet false", async () => {
    expect(await mail.sendMail({ to: "a@b.de", subject: "s", text: "t", html: "h" })).toBe(false);
    expect(createTransportMock).not.toHaveBeenCalled();
  });
});

describe("lib/mail mit Gmail-SMTP", () => {
  beforeEach(() => {
    vi.stubEnv("SMTP_USER", "bookboxd@gmail.com");
    vi.stubEnv("SMTP_PASS", "abcd efgh ijkl mnop");
  });

  it("legt den Transporter erst beim Versand an – mit Gmail-Host, Port 465 und SSL", async () => {
    expect(mail.isMailConfigured()).toBe(true);
    expect(createTransportMock).not.toHaveBeenCalled();

    expect(await mail.sendPasswordResetMail(resetMail())).toBe(true);

    expect(createTransportMock).toHaveBeenCalledWith({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      // Leerzeichen aus dem App-Passwort werden entfernt
      auth: { user: "bookboxd@gmail.com", pass: "abcdefghijklmnop" },
    });
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const message = sendMailMock.mock.calls[0][0];
    expect(message.from).toBe("BookBoxD <bookboxd@gmail.com>");
    expect(message.to).toBe("leserin@example.com");
    expect(message.subject).toBe(de.mail.passwordReset.subject);
    expect(message.text).toContain(LINK);
    expect(message.html).toContain(`href="${LINK}"`);
  });

  it("verwendet den Transporter für weitere E-Mails wieder", async () => {
    await mail.sendPasswordResetMail(resetMail());
    await mail.sendMail({ to: "b@example.com", subject: "s", text: "t", html: "h" });

    expect(createTransportMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledTimes(2);
  });

  it("übernimmt einen eigenen Absender aus SMTP_FROM", async () => {
    vi.stubEnv("SMTP_FROM", "Leseecke <hallo@bookboxd.example>");

    await mail.sendMail({ to: "a@b.de", subject: "s", text: "t", html: "h" });
    expect(sendMailMock.mock.calls[0][0].from).toBe("Leseecke <hallo@bookboxd.example>");
  });

  it("fängt Versandfehler ab und protokolliert sie ohne Link", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    sendMailMock.mockRejectedValueOnce(new Error("Invalid login"));

    expect(await mail.sendPasswordResetMail(resetMail())).toBe(false);

    expect(error).toHaveBeenCalledWith(expect.stringContaining("fehlgeschlagen"), "Invalid login");
    expect(JSON.stringify(error.mock.calls)).not.toContain("TOKEN");
  });
});

describe("buildPasswordResetMail", () => {
  it("enthält Link, Gültigkeit und den Hinweis zum Ignorieren – auf Deutsch", () => {
    const message = mail.buildPasswordResetMail(resetMail(de));

    expect(message.subject).toBe("Neues Passwort für BookBoxD");
    expect(message.text).toContain("Hallo leserin,");
    expect(message.text).toContain("30 Minuten gültig");
    expect(message.text).toContain("einfach ignorieren");
    expect(message.html).toContain("Neues Passwort festlegen");
    expect(message.html).toContain("30 Minuten gültig");
  });

  it("schreibt die E-Mail auf Englisch, wenn die Oberfläche Englisch ist", () => {
    const message = mail.buildPasswordResetMail(resetMail(en));

    expect(message.subject).toBe("Reset your BookBoxD password");
    expect(message.text).toContain("Hi leserin,");
    expect(message.text).toContain("valid for 30 minutes");
    expect(message.text).toContain("didn’t request this");
    expect(message.text).toContain(LINK);
  });

  it("maskiert HTML-Sonderzeichen in Link und Namen", () => {
    const message = mail.buildPasswordResetMail({
      ...resetMail(),
      username: "<b>x</b>",
      link: 'https://bookboxd.example/a?b=1&c="2"',
    });

    expect(message.html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(message.html).toContain('href="https://bookboxd.example/a?b=1&amp;c=&quot;2&quot;"');
    expect(message.html).not.toContain("<b>x</b>");
  });
});
