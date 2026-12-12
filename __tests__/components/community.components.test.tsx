// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const voteForBookMock = vi.fn();
const withdrawVoteMock = vi.fn();

vi.mock("@/actions/community", () => ({
  voteForBook: (...args: unknown[]) => voteForBookMock(...args),
  withdrawVote: (...args: unknown[]) => withdrawVoteMock(...args),
}));

import { VoteButton } from "@/components/VoteButton";

afterEach(() => cleanup());

beforeEach(() => {
  voteForBookMock.mockReset().mockResolvedValue({ success: "Danke! Deine Stimme für „Dune“ ist gezählt." });
  withdrawVoteMock.mockReset().mockResolvedValue({ success: "Deine Stimme wurde zurückgezogen." });
});

describe("Buch des Monats – Abstimmungsknopf (ID-27)", () => {
  it("gibt eine Stimme ab und zeigt die Bestätigung", async () => {
    render(<VoteButton olid="OL100W" title="Dune" votedOlid={null} votedTitle={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Für dieses Buch stimmen" }));

    await waitFor(() => expect(voteForBookMock).toHaveBeenCalledWith("OL100W"));
    expect(await screen.findByText("Danke! Deine Stimme für „Dune“ ist gezählt.")).toBeInTheDocument();
  });

  it("bietet an, eine Stimme von einem anderen Buch hierher zu verschieben", () => {
    render(<VoteButton olid="OL100W" title="Dune" votedOlid="OL200W" votedTitle="Momo" />);
    expect(screen.getByRole("button", { name: "Stimme hierher verschieben" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Deine Stimme liegt gerade bei „Momo“.")).toBeInTheDocument();
  });

  it("zieht die eigene Stimme zurück und zeigt Fehler an", async () => {
    withdrawVoteMock.mockResolvedValueOnce({ error: "Du hast in diesem Monat noch nicht abgestimmt." });
    render(<VoteButton olid="OL100W" title="Dune" votedOlid="OL100W" votedTitle="Dune" />);
    const button = screen.getByRole("button", { name: /Stimme zurückziehen/ });
    expect(button).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(button);

    await waitFor(() => expect(withdrawVoteMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Du hast in diesem Monat noch nicht abgestimmt.")).toBeInTheDocument();
    expect(voteForBookMock).not.toHaveBeenCalled();
  });

  it("nennt in der kompakten Variante das Buch im zugänglichen Namen", async () => {
    render(<VoteButton olid="OL100W" title="Dune" votedOlid={null} votedTitle={null} compact />);
    fireEvent.click(screen.getByRole("button", { name: "Für „Dune“ stimmen" }));
    await waitFor(() => expect(voteForBookMock).toHaveBeenCalledWith("OL100W"));
  });
});
