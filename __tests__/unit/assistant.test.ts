import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createMock, constructorMock, prismaMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  constructorMock: vi.fn(),
  prismaMock: {
    libraryEntry: { findMany: vi.fn() },
    assistantUsage: { upsert: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
  },
}));

// SDK nachbilden, die echten Fehlerklassen aber behalten (instanceof-Prüfungen)
vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  const Real = actual.default;
  class MockAnthropic {
    static APIError = Real.APIError;
    static AuthenticationError = Real.AuthenticationError;
    static RateLimitError = Real.RateLimitError;
    static APIConnectionError = Real.APIConnectionError;
    static InternalServerError = Real.InternalServerError;
    beta = { messages: { create: createMock } };
    constructor(...args: unknown[]) {
      constructorMock(...args);
    }
  }
  return { ...actual, default: MockAnthropic };
});

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

import Anthropic from "@anthropic-ai/sdk";
import {
  ASSISTANT_DAILY_LIMIT,
  ASSISTANT_ERRORS,
  ASSISTANT_MAX_HISTORY,
  buildOpenRouterRequest,
  buildRequest,
  consumeQuota,
  formatLibraryContext,
  generateAnswer,
  getAssistantProvider,
  getRemainingRequests,
  isAssistantAvailable,
  loadLibraryContext,
  OPENROUTER_DEFAULT_MODEL,
  releaseQuota,
  trimHistory,
  type ChatTurn,
} from "@/lib/assistant";

const LIBRARY = formatLibraryContext([
  { status: "READ", rating: 5, book: { title: "Der Name der Rose", authors: ["Umberto Eco"] } },
  { status: "WANT_TO_READ", rating: null, book: { title: "Die Pest", authors: [] } },
]);

const question: ChatTurn[] = [{ role: "user", content: "Was soll ich als Nächstes lesen?" }];

function message(overrides: Record<string, unknown> = {}) {
  return {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    stop_reason: "end_turn",
    stop_details: null,
    content: [{ type: "text", text: "Probier „Das Foucaultsche Pendel“ von Umberto Eco." }],
    usage: { input_tokens: 10, output_tokens: 20 },
    ...overrides,
  };
}

describe("KI-Assistent (ID-31)", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-test");
    // Die Claude-Tests laufen ohne OpenRouter-Schlüssel (OpenRouter hätte sonst Vorrang)
    vi.stubEnv("OPENROUTER_API_KEY", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("Bibliothekskontext", () => {
    it("formatiert Titel, Autoren, Status und Bewertung als abgegrenzten Datenblock", () => {
      expect(LIBRARY).toBe(
        "<bibliothek>\n" +
          "- „Der Name der Rose“ von Umberto Eco | Gelesen | Bewertung: 5/5\n" +
          "- „Die Pest“ von unbekannt | Will lesen\n" +
          "</bibliothek>",
      );
    });

    it("weist auf eine leere Bibliothek hin", () => {
      expect(formatLibraryContext([])).toContain("Die Bibliothek ist noch leer.");
    });

    it("lädt höchstens 30 zuletzt geänderte Einträge ohne weitere Nutzerdaten", async () => {
      prismaMock.libraryEntry.findMany.mockResolvedValueOnce([
        { status: "READING", rating: null, book: { title: "Dune", authors: ["Frank Herbert"] } },
      ]);

      const context = await loadLibraryContext("user_1");

      expect(prismaMock.libraryEntry.findMany).toHaveBeenCalledWith({
        where: { userId: "user_1" },
        orderBy: { updatedAt: "desc" },
        take: 30,
        select: { status: true, rating: true, book: { select: { title: true, authors: true } } },
      });
      expect(context).toContain("„Dune“ von Frank Herbert | Lese ich gerade");
    });
  });

  describe("Anfrage", () => {
    it("nutzt Modell, niedrigen Aufwand, Server-Fallback und Caching – ohne thinking/temperature", () => {
      const params = buildRequest(question, LIBRARY);

      expect(params.model).toBe("claude-opus-5-5");
      expect(params.output_config).toEqual({ effort: "low" });
      expect(params.betas).toEqual(["server-side-fallback-2026-07-01"]);
      expect(params.fallbacks).toBe("default");
      expect(params.cache_control).toEqual({ type: "ephemeral" });
      expect(params.max_tokens).toBeLessThanOrEqual(4000);
      expect(params).not.toHaveProperty("thinking");
      expect(params).not.toHaveProperty("temperature");
    });

    it("hält den Systemprompt frei von Nutzerdaten und legt die Bibliothek in die erste Nutzernachricht", () => {
      const params = buildRequest(question, LIBRARY);

      expect(params.system).toContain("BookBoxD");
      expect(params.system).not.toContain("Der Name der Rose");
      expect(params.messages).toEqual([
        {
          role: "user",
          content: [
            { type: "text", text: `Daten aus meiner BookBoxD-Bibliothek:\n${LIBRARY}` },
            { type: "text", text: "Was soll ich als Nächstes lesen?" },
          ],
        },
      ]);
    });

    it("kürzt den Verlauf auf die letzten Nachrichten und beginnt immer mit einer Nutzerfrage", () => {
      const long: ChatTurn[] = Array.from({ length: 15 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "assistant",
        content: `Nachricht ${i}`,
      }));

      const trimmed = trimHistory(long);
      expect(trimmed.length).toBeLessThanOrEqual(ASSISTANT_MAX_HISTORY);
      expect(trimmed[0]).toEqual({ role: "user", content: "Nachricht 6" });
      expect(trimmed.at(-1)).toEqual({ role: "user", content: "Nachricht 14" });
      expect(trimHistory([{ role: "assistant", content: "Hallo" }])).toEqual([]);
    });
  });

  describe("Antwort", () => {
    it("liefert den Text der Antwort und erzeugt den Client erst bei Bedarf", async () => {
      createMock.mockResolvedValueOnce(message());

      const result = await generateAnswer(question, LIBRARY);

      expect(result).toEqual({ ok: true, answer: "Probier „Das Foucaultsche Pendel“ von Umberto Eco." });
      expect(createMock).toHaveBeenCalledTimes(1);
      const [params, options] = createMock.mock.calls[0];
      expect(params.model).toBe("claude-opus-5-5");
      expect(params.fallbacks).toBe("default");
      expect(options).toEqual({ timeout: 60_000 });
      expect(constructorMock).toHaveBeenCalledWith();
    });

    it("ignoriert Nicht-Text-Blöcke und markiert abgeschnittene Antworten", async () => {
      createMock.mockResolvedValueOnce(
        message({
          stop_reason: "max_tokens",
          content: [
            { type: "thinking", thinking: "", signature: "x" },
            { type: "text", text: "Eine lange Antwort" },
          ],
        }),
      );

      expect(await generateAnswer(question, LIBRARY)).toEqual({ ok: true, answer: "Eine lange Antwort …" });
    });

    it("zeigt bei einer Ablehnung eine höfliche Meldung statt des Inhalts", async () => {
      createMock.mockResolvedValueOnce(
        message({
          stop_reason: "refusal",
          stop_details: { type: "refusal", category: null, explanation: null },
          content: [{ type: "text", text: "Teilantwort, die nicht angezeigt werden darf" }],
        }),
      );

      expect(await generateAnswer(question, LIBRARY)).toEqual({
        ok: false,
        error: ASSISTANT_ERRORS.refusal,
        refused: true,
      });
    });

    it("meldet eine leere Antwort", async () => {
      createMock.mockResolvedValueOnce(message({ content: [] }));
      expect(await generateAnswer(question, LIBRARY)).toEqual({ ok: false, error: ASSISTANT_ERRORS.empty });
    });

    it.each([
      ["AuthenticationError", () => new Anthropic.AuthenticationError(401, {}, "invalid x-api-key", new Headers()), ASSISTANT_ERRORS.auth],
      ["RateLimitError", () => new Anthropic.RateLimitError(429, {}, "rate limited", new Headers()), ASSISTANT_ERRORS.busy],
      ["APIConnectionError", () => new Anthropic.APIConnectionError({ message: "ECONNRESET" }), ASSISTANT_ERRORS.connection],
      ["APIError", () => new Anthropic.InternalServerError(500, {}, "boom", new Headers()), ASSISTANT_ERRORS.generic],
      ["unbekannter Fehler", () => new Error("geheime Details"), ASSISTANT_ERRORS.generic],
    ])("übersetzt %s in eine freundliche Meldung ohne Details", async (_name, makeError, expected) => {
      createMock.mockRejectedValueOnce(makeError());

      const result = await generateAnswer(question, LIBRARY);

      expect(result).toEqual({ ok: false, error: expected });
      expect(JSON.stringify(result)).not.toMatch(/x-api-key|rate limited|ECONNRESET|boom|geheime/);
    });

    it("ruft ohne API-Schlüssel die API nicht auf", async () => {
      vi.stubEnv("ANTHROPIC_API_KEY", "");

      expect(isAssistantAvailable()).toBe(false);
      expect(await generateAnswer(question, LIBRARY)).toEqual({ ok: false, error: ASSISTANT_ERRORS.unavailable });
      expect(createMock).not.toHaveBeenCalled();
    });

    it("ruft ohne Nutzerfrage die API nicht auf", async () => {
      expect(await generateAnswer([{ role: "assistant", content: "Hallo" }], LIBRARY)).toEqual({
        ok: false,
        error: ASSISTANT_ERRORS.empty,
      });
      expect(createMock).not.toHaveBeenCalled();
    });
  });

  describe("Tageskontingent", () => {
    it("zählt atomar per Upsert auf den heutigen Tag (Europe/Istanbul) hoch", async () => {
      vi.useFakeTimers();
      // 22:30 UTC = 01:30 in Istanbul am Folgetag
      vi.setSystemTime(new Date("2026-03-14T22:30:00Z"));
      prismaMock.assistantUsage.upsert.mockResolvedValueOnce({ requests: 3 });

      expect(await consumeQuota("user_1")).toBe(3);
      const date = new Date("2026-03-15T00:00:00Z");
      expect(prismaMock.assistantUsage.upsert).toHaveBeenCalledWith({
        where: { userId_date: { userId: "user_1", date } },
        create: { userId: "user_1", date, requests: 1 },
        update: { requests: { increment: 1 } },
        select: { requests: true },
      });
      vi.useRealTimers();
    });

    it("gibt eine fehlgeschlagene Anfrage wieder frei", async () => {
      await releaseQuota("user_1");
      expect(prismaMock.assistantUsage.updateMany).toHaveBeenCalledWith({
        where: { userId: "user_1", date: expect.any(Date), requests: { gt: 0 } },
        data: { requests: { decrement: 1 } },
      });
    });

    it("berechnet die verbleibenden Fragen und fällt nie unter null", async () => {
      prismaMock.assistantUsage.findUnique.mockResolvedValueOnce(null);
      expect(await getRemainingRequests("user_1")).toBe(ASSISTANT_DAILY_LIMIT);

      prismaMock.assistantUsage.findUnique.mockResolvedValueOnce({ requests: 5 });
      expect(await getRemainingRequests("user_1")).toBe(ASSISTANT_DAILY_LIMIT - 5);

      prismaMock.assistantUsage.findUnique.mockResolvedValueOnce({ requests: ASSISTANT_DAILY_LIMIT + 3 });
      expect(await getRemainingRequests("user_1")).toBe(0);
    });
  });
  describe("Anbieter OpenRouter (Gemini 3.8 Flash)", () => {
    const fetchMock = vi.fn();
    const history: ChatTurn[] = [{ role: "user", content: "Was soll ich als Nächstes lesen?" }];

    beforeEach(() => {
      vi.stubEnv("OPENROUTER_API_KEY", "sk-or-test");
      vi.stubEnv("OPENROUTER_MODEL", "");
      vi.stubGlobal("fetch", fetchMock);
      fetchMock.mockReset();
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    const reply = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

    it("hat Vorrang vor der Claude API, wenn beide Schlüssel gesetzt sind", () => {
      expect(getAssistantProvider()).toBe("openrouter");
      vi.stubEnv("OPENROUTER_API_KEY", "");
      expect(getAssistantProvider()).toBe("anthropic");
      vi.stubEnv("ANTHROPIC_API_KEY", "");
      expect(getAssistantProvider()).toBeNull();
      expect(isAssistantAvailable()).toBe(false);
    });

    it("baut die Anfrage mit Systemprompt, Bibliothek in der ersten Nachricht und Standardmodell", () => {
      const body = buildOpenRouterRequest(history, LIBRARY);
      expect(body.model).toBe(OPENROUTER_DEFAULT_MODEL);
      expect(OPENROUTER_DEFAULT_MODEL).toBe("google/gemini-3.8-flash");
      expect(body.messages[0].role).toBe("system");
      expect(body.messages[1].role).toBe("user");
      expect(body.messages[1].content).toContain("<bibliothek>");
      expect(body.messages[1].content).toContain("Was soll ich als Nächstes lesen?");
    });

    it("lässt das Modell über OPENROUTER_MODEL überschreiben", () => {
      vi.stubEnv("OPENROUTER_MODEL", "google/gemini-3.7-flash");
      expect(buildOpenRouterRequest(history, LIBRARY).model).toBe("google/gemini-3.7-flash");
    });

    it("sendet den Schlüssel als Bearer-Token und liefert die Antwort", async () => {
      fetchMock.mockResolvedValueOnce(
        reply({ choices: [{ finish_reason: "stop", message: { content: " „Der Schatten des Windes“ von Carlos Ruiz Zafón " } }] }),
      );
      const result = await generateAnswer(history, LIBRARY);
      expect(result).toEqual({ ok: true, answer: "„Der Schatten des Windes“ von Carlos Ruiz Zafón" });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
      expect(init.headers.Authorization).toBe("Bearer sk-or-test");
      expect(JSON.parse(init.body).model).toBe("google/gemini-3.8-flash");
    });

    it("markiert abgeschnittene Antworten und behandelt Inhaltsfilter als Ablehnung", async () => {
      fetchMock.mockResolvedValueOnce(reply({ choices: [{ finish_reason: "length", message: { content: "Lang" } }] }));
      expect(await generateAnswer(history, LIBRARY)).toEqual({ ok: true, answer: "Lang …" });

      fetchMock.mockResolvedValueOnce(reply({ choices: [{ finish_reason: "content_filter", message: { content: "" } }] }));
      expect(await generateAnswer(history, LIBRARY)).toEqual({ ok: false, error: ASSISTANT_ERRORS.refusal, refused: true });
    });

    it("übersetzt HTTP-Fehler in freundliche Meldungen ohne Details", async () => {
      fetchMock.mockResolvedValueOnce(reply({ error: { code: 401, message: "No auth" } }, 401));
      expect(await generateAnswer(history, LIBRARY)).toEqual({ ok: false, error: ASSISTANT_ERRORS.auth });

      fetchMock.mockResolvedValueOnce(reply({ error: { code: 402, message: "Insufficient credits" } }, 402));
      expect(await generateAnswer(history, LIBRARY)).toEqual({ ok: false, error: ASSISTANT_ERRORS.busy });

      fetchMock.mockResolvedValueOnce(reply({ error: { code: 429, message: "Rate limited" } }, 429));
      expect(await generateAnswer(history, LIBRARY)).toEqual({ ok: false, error: ASSISTANT_ERRORS.busy });
    });

    it("erkennt Fehler, die OpenRouter mit HTTP 200 meldet, und leere Antworten", async () => {
      fetchMock.mockResolvedValueOnce(reply({ error: { code: 502, message: "Provider down" } }));
      expect(await generateAnswer(history, LIBRARY)).toEqual({ ok: false, error: ASSISTANT_ERRORS.busy });

      fetchMock.mockResolvedValueOnce(reply({ choices: [{ finish_reason: "stop", message: { content: "  " } }] }));
      expect(await generateAnswer(history, LIBRARY)).toEqual({ ok: false, error: ASSISTANT_ERRORS.empty });
    });

    it("meldet Verbindungsfehler und Zeitüberschreitungen", async () => {
      fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
      expect(await generateAnswer(history, LIBRARY)).toEqual({ ok: false, error: ASSISTANT_ERRORS.connection });
    });

    it("ruft die API ohne Nutzernachricht gar nicht erst auf", async () => {
      expect(await generateAnswer([{ role: "assistant", content: "Hallo" }], LIBRARY)).toEqual({
        ok: false,
        error: ASSISTANT_ERRORS.empty,
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
