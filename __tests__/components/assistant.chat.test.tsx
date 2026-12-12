// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const askAssistantMock = vi.fn();

vi.mock("@/actions/assistant", () => ({
  askAssistant: (...args: unknown[]) => askAssistantMock(...args),
}));

import { AssistantChat, EXAMPLE_PROMPTS } from "@/components/AssistantChat";
import { de } from "@/i18n/de";
import { resetAssistantStores } from "@/lib/assistant-chat-store";

afterEach(() => cleanup());

beforeEach(() => {
  askAssistantMock.mockReset();
  window.sessionStorage.clear();
  resetAssistantStores();
});

describe("AssistantChat (ID-31)", () => {
  it("zeigt Beispielfragen, Restkontingent und den KI-Hinweis", () => {
    render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);

    expect(screen.getByText("Noch 12 von 20 Fragen heute")).toBeInTheDocument();
    expect(screen.getByText(/KI-Antworten können falsch sein/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: (name) => EXAMPLE_PROMPTS.includes(name) })).toHaveLength(
      EXAMPLE_PROMPTS.length,
    );
    expect(screen.getByRole("button", { name: "Fragen" })).toBeDisabled();
  });

  it("sendet eine Beispielfrage und zeigt die Antwort im Verlauf", async () => {
    askAssistantMock.mockResolvedValueOnce({ answer: "Wie wäre es mit „Momo“ von Michael Ende?", remaining: 11 });
    render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);

    fireEvent.click(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" }));

    expect(await screen.findByText("Wie wäre es mit „Momo“ von Michael Ende?")).toBeInTheDocument();
    expect(askAssistantMock).toHaveBeenCalledWith([{ role: "user", content: "Was soll ich als Nächstes lesen?" }]);
    expect(screen.getByText("Noch 11 von 20 Fragen heute")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Neues Gespräch" })).toBeInTheDocument();
  });

  it("schickt den bisherigen Verlauf mit und leert ihn bei „Neues Gespräch“", async () => {
    askAssistantMock
      .mockResolvedValueOnce({ answer: "Antwort eins", remaining: 11 })
      .mockResolvedValueOnce({ answer: "Antwort zwei", remaining: 10 });
    render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);
    const input = screen.getByLabelText("Deine Frage");

    fireEvent.change(input, { target: { value: "Frage eins" } });
    fireEvent.click(screen.getByRole("button", { name: "Fragen" }));
    await screen.findByText("Antwort eins");

    fireEvent.change(input, { target: { value: "Frage zwei" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("Antwort zwei");

    expect(askAssistantMock).toHaveBeenLastCalledWith([
      { role: "user", content: "Frage eins" },
      { role: "assistant", content: "Antwort eins" },
      { role: "user", content: "Frage zwei" },
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Neues Gespräch" }));
    expect(screen.queryByText("Antwort eins")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" })).toBeInTheDocument();
  });

  it("zeigt Fehler und legt die Frage zurück ins Eingabefeld", async () => {
    askAssistantMock.mockResolvedValueOnce({ error: "Der Assistent ist gerade sehr gefragt.", remaining: 12 });
    render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);
    const input = screen.getByLabelText("Deine Frage");

    fireEvent.change(input, { target: { value: "Gibt es gute Krimis?" } });
    fireEvent.click(screen.getByRole("button", { name: "Fragen" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Der Assistent ist gerade sehr gefragt.");
    await waitFor(() => expect(input).toHaveValue("Gibt es gute Krimis?"));
    expect(screen.queryByText("Gibt es gute Krimis?", { selector: "p" })).not.toBeInTheDocument();
  });

  it("sperrt die Eingabe, wenn das Tageskontingent aufgebraucht ist", () => {
    render(<AssistantChat owner="u1" initialRemaining={0} dailyLimit={20} maxLength={1000} />);

    expect(screen.getByText("Für heute hast du alle Fragen gestellt.")).toBeInTheDocument();
    expect(screen.getByLabelText("Deine Frage")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" }));
    expect(askAssistantMock).not.toHaveBeenCalled();
  });

  it("zeigt den Zeichenzähler erst kurz vor dem Limit", () => {
    render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);
    const input = screen.getByLabelText("Deine Frage");

    fireEvent.change(input, { target: { value: "a".repeat(799) } });
    expect(screen.queryByText("799 von 1.000 Zeichen")).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "a".repeat(850) } });
    expect(screen.getByText("850 von 1.000 Zeichen")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-describedby", expect.stringContaining(screen.getByText("850 / 1.000").parentElement!.id));
  });

  it("Umschalt+Enter sendet nicht, Enter schon", async () => {
    askAssistantMock.mockResolvedValueOnce({ answer: "Gern!", remaining: 11 });
    render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);
    const input = screen.getByLabelText("Deine Frage");

    fireEvent.change(input, { target: { value: "Zeile eins" } });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(askAssistantMock).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText("Gern!")).toBeInTheDocument();
    expect(input).toHaveValue("");
  });

  it("zeigt während der Anfrage einen Hinweis und eine Ablehnung als Hinweis im Verlauf", async () => {
    let resolve!: (value: unknown) => void;
    askAssistantMock.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);

    fireEvent.click(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" }));
    expect(screen.getByRole("status")).toHaveTextContent("Der Assistent denkt nach …");
    expect(screen.getByRole("button", { name: "Wird gesendet …" })).toBeDisabled();

    resolve({ error: de.assistant.errors.refusal, remaining: 11 });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(de.assistant.errors.refusal);
    expect(alert.className).toContain("honey");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("Noch 11 von 20 Fragen heute")).toBeInTheDocument();
  });

  it("meldet einen Verbindungsabbruch als allgemeinen Fehler", async () => {
    askAssistantMock.mockRejectedValueOnce(new Error("offline"));
    render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);
    const input = screen.getByLabelText("Deine Frage");

    fireEvent.change(input, { target: { value: "Hallo?" } });
    fireEvent.click(screen.getByRole("button", { name: "Fragen" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(de.assistant.errors.generic);
    expect(input).toHaveValue("Hallo?");
  });

  it("speichert den Verlauf im sessionStorage und stellt ihn auf der Seite wieder her", async () => {
    askAssistantMock.mockResolvedValueOnce({ answer: "Antwort eins", remaining: 11 });
    const { unmount } = render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);

    fireEvent.change(screen.getByLabelText("Deine Frage"), { target: { value: "Frage eins" } });
    fireEvent.click(screen.getByRole("button", { name: "Fragen" }));
    await screen.findByText("Antwort eins");

    const stored = JSON.parse(window.sessionStorage.getItem("bbd_assistant:u1")!);
    expect(stored.messages).toEqual([
      { role: "user", content: "Frage eins" },
      { role: "assistant", content: "Antwort eins" },
    ]);

    // „Neuladen“: neuer Store, gleicher sessionStorage
    unmount();
    resetAssistantStores();
    render(<AssistantChat owner="u1" initialRemaining={11} dailyLimit={20} maxLength={1000} />);
    expect(screen.getByText("Antwort eins")).toBeInTheDocument();
    expect(screen.getByText("Frage eins")).toBeInTheDocument();
  });

  it("schließt auf der ganzen Seite das schwebende Fenster", () => {
    window.sessionStorage.setItem("bbd_assistant:u1", JSON.stringify({ open: true, messages: [] }));
    render(<AssistantChat owner="u1" variant="page" initialRemaining={12} dailyLimit={20} maxLength={1000} />);

    expect(JSON.parse(window.sessionStorage.getItem("bbd_assistant:u1")!).open).toBe(false);
  });

  it("enthält einen dezenten Datenschutz-Link statt eines Infokastens", () => {
    render(<AssistantChat owner="u1" initialRemaining={12} dailyLimit={20} maxLength={1000} />);

    expect(screen.queryByText(/an einen KI-Anbieter in den USA/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Datenschutz" })).toHaveAttribute(
      "href",
      "/datenschutz#ki-assistent",
    );
  });
});
