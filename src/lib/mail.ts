import "server-only";
import { createTransport, type Transporter } from "nodemailer";
import type { Dictionary } from "@/i18n";

// E-Mail-Versand über den SMTP-Server von Gmail. Zugangsdaten aus der Umgebung (.env.example):
// SMTP_USER = Gmail-Adresse, SMTP_PASS = App-Passwort, SMTP_FROM = optionaler Absender.
const SMTP_HOST = "smtp.gmail.com";
const SMTP_PORT = 465;
const LOG_PREFIX = "[BookBoxD Mail]";

export type MailMessage = { to: string; subject: string; text: string; html: string };

type SmtpConfig = { user: string; pass: string; from: string };

function getSmtpConfig(): SmtpConfig | null {
  const user = process.env.SMTP_USER?.trim();
  // Google zeigt App-Passwörter in Vierergruppen mit Leerzeichen an – die gehören nicht dazu
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, "");
  if (!user || !pass) return null;
  return { user, pass, from: process.env.SMTP_FROM?.trim() || `BookBoxD <${user}>` };
}

export function isMailConfigured() {
  return getSmtpConfig() !== null;
}

// Erst beim ersten Versand anlegen – ohne SMTP-Konfiguration (Tests, lokale Entwicklung) nie
let transporter: Transporter | undefined;

function getTransporter({ user, pass }: SmtpConfig) {
  transporter ??= createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: true,
    auth: { user, pass },
  });
  return transporter;
}

/** Verschickt eine E-Mail. Gibt false zurück, wenn SMTP nicht konfiguriert ist. */
export async function sendMail(message: MailMessage): Promise<boolean> {
  const config = getSmtpConfig();
  if (!config) return false;
  await getTransporter(config).sendMail({ from: config.from, ...message });
  return true;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type PasswordResetMail = {
  to: string;
  username: string;
  link: string;
  expiresInMinutes: number;
  t: Dictionary;
};

export function buildPasswordResetMail({ to, username, link, expiresInMinutes, t }: PasswordResetMail): MailMessage {
  const m = t.mail.passwordReset;
  const greeting = m.greeting(username);
  const expiry = m.expiry(expiresInMinutes);

  const text = [greeting, "", m.intro, link, "", expiry, "", m.ignore, "", m.signOff, m.team].join("\n");

  const e = escapeHtml;
  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f6efe3;font-family:Georgia,'Times New Roman',serif;color:#3b2a1d;">
    <div style="max-width:520px;margin:0 auto;padding:28px;background:#fffaf1;border:1px solid #e2cfb0;border-radius:12px;">
      <p style="margin:0 0 16px;font-size:20px;font-weight:bold;color:#8f3d1f;">BookBoxD</p>
      <p style="margin:0 0 12px;">${e(greeting)}</p>
      <p style="margin:0 0 20px;">${e(m.intro)}</p>
      <p style="margin:0 0 20px;">
        <a href="${e(link)}" style="display:inline-block;padding:12px 20px;background:#b5532b;color:#fffaf1;text-decoration:none;border-radius:8px;font-weight:bold;">${e(m.button)}</a>
      </p>
      <p style="margin:0 0 20px;font-size:13px;word-break:break-all;"><a href="${e(link)}" style="color:#8f3d1f;">${e(link)}</a></p>
      <p style="margin:0 0 12px;font-size:14px;">${e(expiry)}</p>
      <p style="margin:0 0 20px;font-size:14px;">${e(m.ignore)}</p>
      <p style="margin:0;font-size:14px;">${e(m.signOff)}<br>${e(m.team)}</p>
    </div>
  </body>
</html>`;

  return { to, subject: m.subject, text, html };
}

/**
 * Schickt den Link zum Zurücksetzen des Passworts. Fehler werden nur protokolliert (ohne Token),
 * damit die Antwort an den Browser immer gleich bleibt. Ohne SMTP-Konfiguration steht der Link in der
 * Entwicklung in der Server-Konsole; in Produktion wird nur ein Fehler protokolliert.
 */
export async function sendPasswordResetMail(mail: PasswordResetMail): Promise<boolean> {
  if (!isMailConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`${LOG_PREFIX} SMTP nicht konfiguriert – Link zum Zurücksetzen für ${mail.to}: ${mail.link}`);
    } else {
      console.error(`${LOG_PREFIX} SMTP_USER/SMTP_PASS fehlen – E-Mail zum Zurücksetzen des Passworts nicht gesendet.`);
    }
    return false;
  }

  try {
    return await sendMail(buildPasswordResetMail(mail));
  } catch (error) {
    console.error(
      `${LOG_PREFIX} Versand der E-Mail zum Zurücksetzen des Passworts fehlgeschlagen:`,
      error instanceof Error ? error.message : error,
    );
    return false;
  }
}
