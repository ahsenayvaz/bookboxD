// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const askAssistantMock = vi.fn();

vi.mock("@/actions/assistant", () => ({
  askAssistant: (...args: unknown[]) => askAssistantMock(...args),
}));

import { AssistantChat, EXAMPLE_PROMPTS } from "@/components/AssistantChat";

afterEach(() => cleanup());

beforeEach(() => {
  askAssistantMock.mockReset();
});

describe("AssistantChat (ID-31)", () => {
  it("zeigt Beispielfragen, Restkontingent und den KI-Hinweis", () => {
    render(<AssistantChat initialRemaining={12} dailyLimit={20} maxLength={1000} />);

    expect(screen.getByText("Noch 12 von 20 Fragen heute")).toBeInTheDocument();
    expect(screen.getByText(/von einer KI erzeugt und können falsch/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: (name) => EXAMPLE_PROMPTS.includes(name) })).toHaveLength(
      EXAMPLE_PROMPTS.length,
    );
    expect(screen.getByRole("button", { name: "Fragen" })).toBeDisabled();
  });

  it("sendet eine Beispielfrage und zeigt die Antwort im Verlauf", async () => {
    askAssistantMock.mockResolvedValueOnce({ answer: "Wie wäre es mit „Momo“ von Michael Ende?", remaining: 11 });
    render(<AssistantChat initialRemaining={12} dailyLimit={20} maxLength={1000} />);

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
    render(<AssistantChat initialRemaining={12} dailyLimit={20} maxLength={1000} />);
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
    render(<AssistantChat initialRemaining={12} dailyLimit={20} maxLength={1000} />);
    const input = screen.getByLabelText("Deine Frage");

    fireEvent.change(input, { target: { value: "Gibt es gute Krimis?" } });
    fireEvent.click(screen.getByRole("button", { name: "Fragen" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Der Assistent ist gerade sehr gefragt.");
    await waitFor(() => expect(input).toHaveValue("Gibt es gute Krimis?"));
    expect(screen.queryByText("Gibt es gute Krimis?", { selector: "p" })).not.toBeInTheDocument();
  });

  it("sperrt die Eingabe, wenn das Tageskontingent aufgebraucht ist", () => {
    render(<AssistantChat initialRemaining={0} dailyLimit={20} maxLength={1000} />);

    expect(screen.getByText("Für heute hast du alle Fragen gestellt.")).toBeInTheDocument();
    expect(screen.getByLabelText("Deine Frage")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Was soll ich als Nächstes lesen?" }));
    expect(askAssistantMock).not.toHaveBeenCalled();
  });
});
