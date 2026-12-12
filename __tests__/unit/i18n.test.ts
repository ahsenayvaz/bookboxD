import { describe, expect, it } from "vitest";
import { de } from "@/i18n/de";
import { en } from "@/i18n/en";
import {
  DEFAULT_LOCALE,
  dictionaries,
  formatDate,
  formatMonthKey,
  formatNumber,
  formatWeekday,
  isLocale,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  otherLocale,
  parseLocale,
  readLocaleCookie,
  serializeLocaleCookie,
} from "@/i18n";

type Entry = { path: string; value: unknown };

// Alle Blätter eines Wörterbuchs mit Pfad (Arrays werden pro Index geprüft)
function leaves(value: unknown, path = ""): Entry[] {
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
  }
  return [{ path, value }];
}

// Funktionen mit Objekt-Parametern brauchen passende Beispielwerte
const SAMPLE_ARGS: Record<string, unknown[]> = {
  "blindDate.teaserAbout": [{ themes: ["Liebe", "Krieg"], place: "in Wien", time: null, fiction: true }],
};

// Funktionen mit typischen Beispielwerten aufrufen – Zahlen für Mengen, Text für Titel/Namen
function sample(fn: (...args: never[]) => unknown, path = "") {
  const args = SAMPLE_ARGS[path] ?? Array.from({ length: fn.length }, (_, i) => (i === 0 ? 2 : "Beispiel"));
  return (fn as (...a: unknown[]) => unknown)(...args);
}

describe("Wörterbücher (ID-25)", () => {
  const deLeaves = leaves(de);
  const enLeaves = leaves(en);

  it("haben in Deutsch und Englisch genau dieselben Schlüssel", () => {
    const dePaths = deLeaves.map((l) => l.path).sort();
    const enPaths = enLeaves.map((l) => l.path).sort();
    expect(enPaths.filter((p) => !dePaths.includes(p))).toEqual([]);
    expect(dePaths.filter((p) => !enPaths.includes(p))).toEqual([]);
    expect(dePaths.length).toBeGreaterThan(300);
  });

  it.each([
    ["de", deLeaves],
    ["en", enLeaves],
  ] as const)("enthält in %s keine leeren Texte", (_locale, entries) => {
    // Der erste Eintrag der Sternebeschriftungen ist bewusst leer (Index 0 = keine Bewertung)
    const empty = entries.filter(
      ({ path, value }) => path !== "rating.labels.0" && typeof value === "string" && value.trim() === "",
    );
    expect(empty).toEqual([]);
  });

  it.each([
    ["de", deLeaves],
    ["en", enLeaves],
  ] as const)("liefert in %s nur Texte oder Funktionen, die nicht leere Texte erzeugen", (_locale, entries) => {
    for (const { path, value } of entries) {
      if (typeof value === "function") {
        const result = sample(value as (...args: never[]) => unknown, path);
        expect(typeof result, path).toBe("string");
        expect((result as string).trim(), path).not.toBe("");
      } else {
        expect(typeof value, path).toBe("string");
      }
    }
  });

  it("verwendet für jeden Schlüssel denselben Werttyp (Text bzw. Funktion mit gleicher Parameterzahl)", () => {
    const enByPath = new Map(enLeaves.map((l) => [l.path, l.value]));
    for (const { path, value } of deLeaves) {
      const other = enByPath.get(path);
      expect(typeof other, path).toBe(typeof value);
      if (typeof value === "function") expect((other as () => unknown).length, path).toBe(value.length);
    }
  });

  it("übersetzt die Oberfläche tatsächlich (Stichproben unterscheiden sich)", () => {
    expect(de.header.books).toBe("Bücher");
    expect(en.header.books).toBe("Books");
    expect(de.search.resultsFor(1234)).toBe("1.234 Treffer für");
    expect(en.search.resultsFor(1234)).toBe("1,234 results for");
    expect(en.search.resultsFor(1)).toBe("1 result for");
    expect(de.challenge.readOf(1)).toBe("von 1 Buch gelesen");
    expect(en.challenge.readOf(3)).toBe("of 3 books read");
  });

  it("stellt beide Sprachen über dictionaries bereit", () => {
    expect(dictionaries.de).toBe(de);
    expect(dictionaries.en).toBe(en);
  });
});

describe("Sprach-Cookie (ID-25)", () => {
  it("erkennt nur de und en als Sprache", () => {
    expect(isLocale("de")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("tr")).toBe(false);
    expect(isLocale("EN")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
    expect(isLocale(1)).toBe(false);
  });

  it("fällt bei unbekannten oder fehlenden Werten auf Deutsch zurück", () => {
    expect(DEFAULT_LOCALE).toBe("de");
    expect(parseLocale("en")).toBe("en");
    expect(parseLocale("fr")).toBe("de");
    expect(parseLocale("")).toBe("de");
    expect(parseLocale(null)).toBe("de");
    expect(parseLocale("<script>")).toBe("de");
  });

  it("liest die Sprache aus einem Cookie-String", () => {
    expect(readLocaleCookie(undefined)).toBe("de");
    expect(readLocaleCookie("")).toBe("de");
    expect(readLocaleCookie("bbd_locale=en")).toBe("en");
    expect(readLocaleCookie("bbd_theme=light; bbd_locale=en; bbd_session=abc")).toBe("en");
    expect(readLocaleCookie("bbd_locale=de")).toBe("de");
    expect(readLocaleCookie("bbd_locale=xx")).toBe("de");
    expect(readLocaleCookie("x_bbd_locale=en")).toBe("de");
    expect(readLocaleCookie("bbd_locale=%E0%A4%A")).toBe("de");
    expect(readLocaleCookie("ohne-gleichheitszeichen; bbd_locale=en")).toBe("en");
  });

  it("serialisiert das Cookie für ein Jahr, pfadweit und SameSite=Lax", () => {
    expect(LOCALE_COOKIE).toBe("bbd_locale");
    expect(LOCALE_COOKIE_MAX_AGE).toBe(31536000);
    expect(serializeLocaleCookie("en")).toBe("bbd_locale=en; Path=/; Max-Age=31536000; SameSite=Lax");
    expect(serializeLocaleCookie("de", true)).toBe("bbd_locale=de; Path=/; Max-Age=31536000; SameSite=Lax; Secure");
  });

  it("wechselt im Umschalter zur jeweils anderen Sprache", () => {
    expect(otherLocale("de")).toBe("en");
    expect(otherLocale("en")).toBe("de");
  });
});

describe("Sprachabhängige Formatierung (ID-25)", () => {
  it("formatiert Zahlen je nach Sprache", () => {
    expect(formatNumber(12345, "de")).toBe("12.345");
    expect(formatNumber(12345, "en")).toBe("12,345");
    expect(formatNumber(4.25, "de", { maximumFractionDigits: 1 })).toBe("4,3");
    expect(formatNumber(4.25, "en", { maximumFractionDigits: 1 })).toBe("4.3");
  });

  it("formatiert Datum, Monat und Wochentag je nach Sprache", () => {
    const date = new Date("2026-12-05T10:00:00Z");
    expect(formatDate(date, "de", { timeZone: "UTC" })).toBe("5.12.2026");
    expect(formatDate(date, "en", { timeZone: "UTC" })).toBe("12/5/2026");
    expect(formatMonthKey("2026-12", "de")).toBe("Dezember 2026");
    expect(formatMonthKey("2026-01", "en")).toBe("January 2026");
    expect(formatWeekday("2026-12-07", "de")).toMatch(/^Mo\.?$/);
    expect(formatWeekday("2026-12-07", "en")).toMatch(/^Mon/);
  });
});
