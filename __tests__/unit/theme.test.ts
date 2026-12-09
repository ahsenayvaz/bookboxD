// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_THEME,
  isTheme,
  nextTheme,
  parseTheme,
  readThemeCookie,
  serializeThemeCookie,
  THEME_COOKIE,
  THEME_COOKIE_MAX_AGE,
  THEME_INIT_SCRIPT,
} from "@/lib/theme";

function clearCookies() {
  for (const name of [THEME_COOKIE, "other", "xbbd_theme"]) {
    document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
}

describe("Farbschema-Helfer (ID-26)", () => {
  it("akzeptiert nur dark, light und system", () => {
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("light")).toBe(true);
    expect(isTheme("system")).toBe(true);
    expect(isTheme("Light")).toBe(false);
    expect(isTheme("")).toBe(false);
    expect(isTheme(undefined)).toBe(false);
    expect(isTheme(1)).toBe(false);
  });

  it("fällt bei unbekannten Werten auf das dunkle Standard-Design zurück", () => {
    expect(DEFAULT_THEME).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("<script>")).toBe("dark");
    expect(parseTheme(null)).toBe("dark");
    expect(parseTheme(["light"])).toBe("dark");
  });

  it("liest das Cookie sicher aus document.cookie", () => {
    expect(readThemeCookie(undefined)).toBe("dark");
    expect(readThemeCookie("")).toBe("dark");
    expect(readThemeCookie("bbd_theme=light")).toBe("light");
    expect(readThemeCookie("bbd_session=abc.def; bbd_theme=system; other=1")).toBe("system");
    expect(readThemeCookie("  bbd_theme = light ")).toBe("light");
    expect(readThemeCookie("bbd_theme=%6Cight")).toBe("light");
    // ähnliche Namen, manipulierte oder kaputte Werte
    expect(readThemeCookie("xbbd_theme=light")).toBe("dark");
    expect(readThemeCookie("bbd_theme=hacker")).toBe("dark");
    expect(readThemeCookie("bbd_theme=%E0%A4%A")).toBe("dark");
    expect(readThemeCookie("bbd_theme")).toBe("dark");
  });

  it("serialisiert das Cookie für ein Jahr, pfadweit und SameSite=Lax", () => {
    expect(THEME_COOKIE_MAX_AGE).toBe(31_536_000);
    expect(serializeThemeCookie("light")).toBe("bbd_theme=light; Path=/; Max-Age=31536000; SameSite=Lax");
    expect(serializeThemeCookie("system", true)).toBe(
      "bbd_theme=system; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
    );
  });

  it("wechselt reihum Dunkel → Hell → System → Dunkel", () => {
    expect(nextTheme("dark")).toBe("light");
    expect(nextTheme("light")).toBe("system");
    expect(nextTheme("system")).toBe("dark");
  });
});

describe("Inline-Skript gegen Aufblitzen (ID-26)", () => {
  afterEach(() => {
    clearCookies();
    document.documentElement.setAttribute("data-theme", "dark");
  });

  const run = () => new Function(THEME_INIT_SCRIPT)();

  it("übernimmt die gespeicherte Wahl vor dem ersten Paint", () => {
    document.documentElement.setAttribute("data-theme", "dark");
    document.cookie = "other=1; Path=/";
    document.cookie = "bbd_theme=light; Path=/";
    run();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    document.cookie = "bbd_theme=system; Path=/";
    run();
    expect(document.documentElement.getAttribute("data-theme")).toBe("system");
  });

  it("lässt den Server-Standard bei fehlendem oder ungültigem Cookie stehen", () => {
    document.documentElement.setAttribute("data-theme", "dark");
    run();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    document.cookie = 'bbd_theme=light" onload="x; Path=/';
    document.cookie = "xbbd_theme=light; Path=/";
    run();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });
});
