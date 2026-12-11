import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { encrypt, SESSION_COOKIE } from "@/lib/session";
import { config, proxy } from "@/proxy";

const TEST_SECRET = "0123456789abcdef0123456789abcdef_bookboxd_test";

describe("Proxy-Routenschutz (UC-01, UC-02, NFA-01)", () => {
  const originalSecret = process.env.SESSION_SECRET;

  beforeEach(() => {
    process.env.SESSION_SECRET = TEST_SECRET;
  });

  afterEach(() => {
    process.env.SESSION_SECRET = originalSecret;
  });

  // ID-25: Der Proxy läuft jetzt auf allen Seiten (Sprach-Umschreibung), aber nicht auf Interna und Dateien
  it("läuft auf allen Seiten inkl. /settings, /library, /leser und /assistent, aber nicht auf Interna und Dateien", () => {
    const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url, nextConfig: {} });
    for (const url of ["/", "/settings", "/library", "/leser", "/assistent", "/search", "/book/OL1W", "/u/leser_1"]) {
      expect(matches(url), url).toBe(true);
    }
    for (const url of ["/api/avatar/u1", "/_next/static/chunk.js", "/icon.svg", "/logo.png"]) {
      expect(matches(url), url).toBe(false);
    }
  });

  it("leitet nicht angemeldete Besucher von /settings und /library zu /login weiter", async () => {
    const resSettings = await proxy(new NextRequest("http://localhost:3000/settings"));
    expect(resSettings.status).toBe(307);
    expect(resSettings.headers.get("location")).toBe("http://localhost:3000/login");

    const resLibrary = await proxy(new NextRequest("http://localhost:3000/library"));
    expect(resLibrary.status).toBe(307);
    expect(resLibrary.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("leitet nicht angemeldete Besucher von /leser zu /login weiter (ID-16)", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/leser"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("leitet nicht angemeldete Besucher von /assistent zu /login weiter (ID-31)", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/assistent"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("leitet bei manipuliertem Session-Cookie ebenfalls zu /login weiter", async () => {
    const req = new NextRequest("http://localhost:3000/settings", {
      headers: { cookie: `${SESSION_COOKIE}=ungueltig.token.wert` },
    });
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("lässt angemeldete Nutzer mit gültigem Session-Cookie passieren", async () => {
    const token = await encrypt({ userId: "user_1" });
    const req = new NextRequest("http://localhost:3000/settings", {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    });
    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });
});

describe("Proxy-Sprachumschreibung (ID-25)", () => {
  const rewrittenTo = (res: Response) => res.headers.get("x-middleware-rewrite");

  it("schreibt ohne Sprach-Cookie intern auf die deutsche Fassung um – die URL bleibt gleich", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/search?q=ali"));
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(rewrittenTo(res)).toBe("http://localhost:3000/de/search?q=ali");
  });

  it("schreibt mit bbd_locale=en auf die englische Fassung um, auch die Startseite", async () => {
    const headers = { cookie: "bbd_locale=en" };
    expect(rewrittenTo(await proxy(new NextRequest("http://localhost:3000/", { headers })))).toBe(
      "http://localhost:3000/en",
    );
    expect(rewrittenTo(await proxy(new NextRequest("http://localhost:3000/book/OL1W", { headers })))).toBe(
      "http://localhost:3000/en/book/OL1W",
    );
  });

  it("ignoriert unbekannte Sprachwerte und nutzt Deutsch", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/top", { headers: { cookie: "bbd_locale=fr" } }));
    expect(rewrittenTo(res)).toBe("http://localhost:3000/de/top");
  });

  it("leitet geschützte Seiten weiterhin vor der Umschreibung zu /login weiter", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/library", { headers: { cookie: "bbd_locale=en" } }));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });
});
