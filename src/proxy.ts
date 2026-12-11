import { NextResponse, type NextRequest } from "next/server";
import { decrypt, SESSION_COOKIE } from "@/lib/session";

// Optimistische Prüfung anhand des Cookies – die eigentliche Autorisierung
// passiert serverseitig in lib/dal.ts bzw. in den Server Actions.
// /login und /register werden hier bewusst NICHT umgeleitet: Ein gültig signiertes Cookie kann
// zu einem gelöschten Nutzer gehören – sonst landet man in einer Schleife und kann sich nicht anmelden.
// Diese Weiterleitung prüft der Auth-Layout gegen die Datenbank (RedirectIfSignedIn).
const PROTECTED = ["/settings", "/library", "/leser", "/assistent"];

export async function proxy(req: NextRequest) {
  const session = await decrypt(req.cookies.get(SESSION_COOKIE)?.value);
  const { pathname } = req.nextUrl;

  // /leser (ID-16) und /assistent (ID-31) sind nur für angemeldete Nutzer
  if (!session && PROTECTED.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.redirect(new URL("/login", req.nextUrl));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/settings/:path*", "/library/:path*", "/leser/:path*", "/assistent/:path*"],
};
