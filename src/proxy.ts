import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, parseLocale } from "@/i18n/locale";
import { decrypt, SESSION_COOKIE } from "@/lib/session";

// Optimistische Prüfung anhand des Cookies – die eigentliche Autorisierung
// passiert serverseitig in lib/dal.ts bzw. in den Server Actions.
// /login und /register werden hier bewusst NICHT umgeleitet: Ein gültig signiertes Cookie kann
// zu einem gelöschten Nutzer gehören – sonst landet man in einer Schleife und kann sich nicht anmelden.
// Diese Weiterleitung prüft der Auth-Layout gegen die Datenbank (RedirectIfSignedIn).
export const PROTECTED = ["/settings", "/library", "/leser", "/assistent"];

function isProtected(pathname: string) {
  return PROTECTED.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // /leser (ID-16) und /assistent (ID-31) sind nur für angemeldete Nutzer
  if (isProtected(pathname) && !(await decrypt(req.cookies.get(SESSION_COOKIE)?.value))) {
    return NextResponse.redirect(new URL("/login", req.nextUrl));
  }

  // ID-25: Sprache aus dem Cookie (Standard Deutsch) → intern auf app/[lang]/… umschreiben.
  // Die URL im Browser bleibt gleich; jede Sprache hat ihre eigene, statisch vorgerenderte Seite.
  const locale = parseLocale(req.cookies.get(LOCALE_COOKIE)?.value);
  const url = req.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Alle Seiten – außer Next.js-Interna, Route Handlern unter /api und Dateien mit Endung
  // (public/, icon.svg, robots.txt …)
  matcher: ["/((?!api/|_next/|_vercel/|.*\\..*).*)"],
};
