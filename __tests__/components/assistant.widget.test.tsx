// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const askAssistantMock = vi.fn();
const getCurrentUserMock = vi.fn();
const isAvailableMock = vi.fn();
const getRemainingMock = vi.fn();
let pathname = "/";

vi.mock("@/actions/assistant", () => ({
  askAssistant: (...args: unknown[]) => askAssistantMock(...args),
}));
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/lib/dal", () => ({ getCurrentUser: () => getCurrentUserMock() }));
vi.mock("@/lib/assistant", () => ({
  ASSISTANT_DAILY_LIMIT: 20,
  ASSISTANT_MAX_MESSAGE_LENGTH: 1000,
  isAssistantAvailable: () => isAvailableMock(),
  getRemainingRequests: (id: string) => getRemainingMock(id),
}));

import { AssistantWidget, isWidgetHiddenOn } from "@/components/AssistantWidget";
import { FloatingAssistant } from "@/components/FloatingAssistant";
import { isNearBottom } from "@/components/AssistantChat";
import { resetAssistantStores } from "@/lib/assistant-chat-store";

const KEY = "bbd_assistant:u1";

function renderWidget(remaining = 12) {
  return render(<AssistantWidget owner="u1" initialRemaining={remaining} dailyLimit={20} maxLength={1000} />);
}

// Der Knopf unten rechts – im offenen Zustand heißt auch das X in der Titelleiste „Assistent schließen“
function launcher() {
  return screen
    .getAllByRole("button", { name: /^KI-Assistent öffnen|^Assistent schließen$/ })
    .find((button) => button.hasAttribute("aria-controls"))!;
}

// jsdom kennt kein Layout: Scrollmaße des Verlaufs von Hand festlegen
function fakeScroll(el: HTMLElement, { scrollHeight, clientHeight }: { scrollHeight: number; clientHeight: number }) {
  let top = 0;
  Object.defineProperty(el, "scrollHeight", { configurable: true, get: () => scrollHeight });
  Object.defineProperty(el, "clientHeight", { configurable: true, get: () => clientHeight });
  Object.defineProperty(el, "scrollTop", {
    configurable: true,
    get: () => top,
    set: (value: number) => {
      top = Math.max(0, Math.min(value, scrollHeight - clientHeight));
    },
  });
}

afterEach(() => cleanup());

beforeEach(() => {
  askAssistantMock.mockReset();
  window.sessionStorage.clear();
  resetAssistantStores();
  pathname = "/";
});

describe("AssistantWidget – schwebender Assistent (ID-31)", () => {
  it("zeigt nur den Knopf; ein Klick öffnet das Fenster und setzt den Fokus ins Eingabefeld", () => {
    renderWidget();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(launcher()).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(launcher());

    const dialog = screen.getByRole("dialog", { name: "KI-Assistent" });
    expect(dialog).toHaveAttribute("aria-modal", "false");
    expect(launcher()).toHaveAttribute("aria-expanded", "true");
    expect(within(dialog).getByLabelText("Deine Frage")).toHaveFocus();
    expect(within(dialog).getByText("Noch 12 von 20 Fragen heute")).toBeInTheDocument();
  });

  it("schließt mit Esc und gibt den Fokus an den Knopf zurück", () => {
    renderWidget();
    fireEvent.click(launcher());

    fireEvent.keyDown(screen.getByLabelText("Deine Frage"), { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(launcher()).toHaveFocus();
    expect(launcher()).toHaveAttribute("aria-expanded", "false");
  });

  it("schließt über das X in der Titelleiste", () => {
    renderWidget();
    fireEvent.click(launcher());

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Assistent schließen" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(launcher()).toHaveFocus();
  });

  it("verlinkt auf die ganze Seite /assistent", () => {
    renderWidget();
    fireEvent.click(launcher());

    expect(screen.getByRole("link", { name: "Als ganze Seite öffnen" })).toHaveAttribute("href", "/assistent");
  });

  it("sendet Fragen und merkt sich Verlauf und offenes Fenster im sessionStorage", async () => {
    askAssistantMock.mockResolvedValueOnce({ answer: "Probier „Momo“.", remaining: 11 });
    renderWidget();
    fireEvent.click(launcher());

    fireEvent.change(screen.getByLabelText("Deine Frage"), { target: { value: "Ein Tipp?" } });
    fireEvent.keyDown(screen.getByLabelText("Deine Frage"), { key: "Enter" });

    expect(await screen.findByText("Probier „Momo“.")).toBeInTheDocument();
    expect(screen.getByText("Noch 11 von 20 Fragen heute")).toBeInTheDocument();
    expect(JSON.parse(window.sessionStorage.getItem(KEY)!)).toEqual({
      open: true,
      messages: [
        { role: "user", content: "Ein Tipp?" },
        { role: "assistant", content: "Probier „Momo“." },
      ],
    });
  });

  it("stellt nach dem Neuladen Verlauf und offenes Fenster wieder her, ohne den Fokus zu verschieben", () => {
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify({
        open: true,
        messages: [
          { role: "user", content: "Alte Frage" },
          { role: "assistant", content: "Alte Antwort" },
        ],
      }),
    );
    renderWidget();

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Alte Frage")).toBeInTheDocument();
    expect(within(dialog).getByText("Alte Antwort")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Deine Frage")).not.toHaveFocus();
  });

  it("legt eine unbeantwortete Frage nach dem Neuladen zurück ins Eingabefeld und ignoriert Unsinn", () => {
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify({
        open: true,
        messages: [{ role: "system", content: "x" }, { role: "user" }, { role: "user", content: "Noch offen?" }],
      }),
    );
    renderWidget();

    expect(screen.getByLabelText("Deine Frage")).toHaveValue("Noch offen?");
    expect(screen.queryByText("Noch offen?", { selector: "p" })).not.toBeInTheDocument();
  });

  it("verwirft kaputte Daten und Verläufe anderer Konten", () => {
    window.sessionStorage.setItem(KEY, "{kaputt");
    window.sessionStorage.setItem("bbd_assistant:jemand-anderes", JSON.stringify({ open: true, messages: [] }));
    renderWidget();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem("bbd_assistant:jemand-anderes")).toBeNull();
  });

  it("markiert eine Antwort, die bei geschlossenem Fenster ankommt", async () => {
    let resolve!: (value: unknown) => void;
    askAssistantMock.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    renderWidget();
    fireEvent.click(launcher());
    fireEvent.click(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" }));
    fireEvent.keyDown(screen.getByLabelText("Deine Frage"), { key: "Escape" });

    await act(async () => resolve({ answer: "Fertig!", remaining: 11 }));

    expect(screen.getByRole("button", { name: "KI-Assistent öffnen (Neue Antwort)" })).toBeInTheDocument();
    expect(screen.getByTestId("assistant-unread")).toBeInTheDocument();

    fireEvent.click(launcher());
    expect(screen.getByText("Fertig!")).toBeInTheDocument();
    expect(screen.queryByTestId("assistant-unread")).not.toBeInTheDocument();
  });

  it.each(["/assistent", "/de/assistent", "/login", "/register", "/passwort-vergessen"])(
    "erscheint nicht auf %s",
    (path) => {
      pathname = path;
      const { container } = renderWidget();
      expect(container).toBeEmptyDOMElement();
    },
  );
});

describe("Verlauf scrollt nur mit, wenn man unten ist", () => {
  it("erkennt „nahe am Ende“", () => {
    expect(isNearBottom({ scrollHeight: 1000, clientHeight: 300, scrollTop: 700 })).toBe(true);
    expect(isNearBottom({ scrollHeight: 1000, clientHeight: 300, scrollTop: 650 })).toBe(true);
    expect(isNearBottom({ scrollHeight: 1000, clientHeight: 300, scrollTop: 500 })).toBe(false);
  });

  it("scrollt beim Senden ans Ende und zeigt bei neuer Antwort deren Anfang", async () => {
    let resolve!: (value: unknown) => void;
    askAssistantMock.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    renderWidget();
    fireEvent.click(launcher());
    const log = screen.getByRole("log");
    fakeScroll(log, { scrollHeight: 1000, clientHeight: 300 });

    fireEvent.click(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" }));
    expect(log.scrollTop).toBe(700);

    const offsetTop = vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockReturnValue(500);
    await act(async () => resolve({ answer: "Eine sehr lange Antwort …", remaining: 11 }));

    // Anfang der Antwort (500 − 12 px Abstand) statt ganz nach unten
    expect(log.scrollTop).toBe(488);
    offsetTop.mockRestore();
  });

  it("reißt nicht nach unten, wenn man hochgescrollt hat, und bietet „Neue Nachrichten“ an", async () => {
    let resolve!: (value: unknown) => void;
    askAssistantMock.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    renderWidget();
    fireEvent.click(launcher());
    const log = screen.getByRole("log");
    fakeScroll(log, { scrollHeight: 1000, clientHeight: 300 });

    fireEvent.click(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" }));

    // Während der Assistent nachdenkt, scrollt man nach oben
    log.scrollTop = 100;
    fireEvent.scroll(log);
    expect(screen.queryByRole("button", { name: "Neue Nachrichten" })).not.toBeInTheDocument();

    await act(async () => resolve({ answer: "Antwort", remaining: 11 }));

    expect(log.scrollTop).toBe(100);
    const jump = screen.getByRole("button", { name: "Neue Nachrichten" });

    fireEvent.click(jump);
    expect(log.scrollTop).toBe(700);
    expect(screen.queryByRole("button", { name: "Neue Nachrichten" })).not.toBeInTheDocument();
  });
});

describe("isWidgetHiddenOn", () => {
  it("blendet nur die vorgesehenen Seiten aus, mit oder ohne Sprachpräfix", () => {
    expect(isWidgetHiddenOn("/assistent")).toBe(true);
    expect(isWidgetHiddenOn("/en/login")).toBe(true);
    expect(isWidgetHiddenOn("/passwort-zuruecksetzen/abc")).toBe(true);
    expect(isWidgetHiddenOn("/")).toBe(false);
    expect(isWidgetHiddenOn("/de")).toBe(false);
    expect(isWidgetHiddenOn(null)).toBe(false);
    expect(isWidgetHiddenOn("/library")).toBe(false);
    expect(isWidgetHiddenOn("/assistenten-tipps")).toBe(false);
  });
});

describe("FloatingAssistant (Server-Komponente)", () => {
  beforeEach(() => {
    getCurrentUserMock.mockReset();
    isAvailableMock.mockReset();
    getRemainingMock.mockReset();
  });

  it("zeigt nichts für abgemeldete Besucher", async () => {
    getCurrentUserMock.mockResolvedValue(null);
    isAvailableMock.mockReturnValue(true);

    expect(await FloatingAssistant()).toBeNull();
    expect(getRemainingMock).not.toHaveBeenCalled();
  });

  it("zeigt nichts, wenn kein KI-Anbieter eingerichtet ist", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1" });
    isAvailableMock.mockReturnValue(false);

    expect(await FloatingAssistant()).toBeNull();
  });

  it("rendert das Widget mit dem Restkontingent des Nutzers", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1" });
    isAvailableMock.mockReturnValue(true);
    getRemainingMock.mockResolvedValue(7);

    render((await FloatingAssistant())!);
    fireEvent.click(launcher());

    expect(getRemainingMock).toHaveBeenCalledWith("u1");
    expect(screen.getByText("Noch 7 von 20 Fragen heute")).toBeInTheDocument();
  });
});
