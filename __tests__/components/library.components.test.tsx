// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const setReadingStatusMock = vi.fn();
const setRatingMock = vi.fn();
const updateProgressMock = vi.fn();
const saveReviewMock = vi.fn();
const deleteReviewMock = vi.fn();
const setChallengeGoalMock = vi.fn();
const removeChallengeMock = vi.fn();

vi.mock("@/actions/library", () => ({
  setReadingStatus: (...args: unknown[]) => setReadingStatusMock(...args),
  setRating: (...args: unknown[]) => setRatingMock(...args),
  updateProgress: (...args: unknown[]) => updateProgressMock(...args),
}));

vi.mock("@/actions/review", () => ({
  saveReview: (...args: unknown[]) => saveReviewMock(...args),
  deleteReview: (...args: unknown[]) => deleteReviewMock(...args),
}));

vi.mock("@/actions/challenge", () => ({
  setChallengeGoal: (...args: unknown[]) => setChallengeGoalMock(...args),
  removeChallenge: (...args: unknown[]) => removeChallengeMock(...args),
}));

import { ChallengeForm } from "@/components/ChallengeForm";
import { ProgressBar } from "@/components/ProgressBar";
import { ProgressForm } from "@/components/ProgressForm";
import { ReviewForm } from "@/components/ReviewForm";
import { StarRating } from "@/components/StarRating";
import { StatusButtons } from "@/components/StatusButtons";

afterEach(() => cleanup());

beforeEach(() => {
  setReadingStatusMock.mockReset().mockResolvedValue(undefined);
  setRatingMock.mockReset().mockResolvedValue({});
  updateProgressMock.mockReset().mockResolvedValue({ success: "Gespeichert" });
  saveReviewMock.mockReset().mockResolvedValue({ success: "Rezension veröffentlicht." });
  deleteReviewMock.mockReset().mockResolvedValue(undefined);
  setChallengeGoalMock.mockReset().mockResolvedValue({ success: "Leseziel gespeichert." });
  removeChallengeMock.mockReset().mockResolvedValue(undefined);
});

describe("Bibliothek-, Fortschritts- und Bewertungs-Komponenten (UC-04, UC-05, UC-06)", () => {
  it("rendert ProgressBar mit korrekten ARIA-Prozentwerten und optionaler Plan-Markierung", () => {
    render(<ProgressBar value={150} max={300} label="Lesefortschritt" marker={180} />);
    const bar = screen.getByRole("progressbar", { name: "Lesefortschritt" });
    expect(bar).toHaveAttribute("aria-valuenow", "150");
    expect(bar).toHaveAttribute("aria-valuemax", "300");
    expect(bar).toHaveAttribute("aria-valuetext", "50 %");
  });

  it("wechselt und entfernt Leselisten über StatusButtons (UC-04)", async () => {
    const { container, rerender } = render(<StatusButtons olid="OL100W" status="READING" />);
    const group = container.querySelector("[aria-busy]")!;

    const readingBtn = screen.getByRole("button", { name: "Lese ich" });
    const readBtn = screen.getByRole("button", { name: "Gelesen" });
    expect(readingBtn).toHaveAttribute("aria-pressed", "true");
    expect(readBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(readBtn);
    await waitFor(() => expect(setReadingStatusMock).toHaveBeenCalledWith("OL100W", "READ"));
    // Wie in der Anwendung: Speichern abwarten, danach liefert die neu geladene Seite den neuen Status
    await waitFor(() => expect(group).toHaveAttribute("aria-busy", "false"));
    rerender(<StatusButtons olid="OL100W" status="READ" />);
    expect(readBtn).toHaveAttribute("aria-pressed", "true");
    expect(readingBtn).toHaveAttribute("aria-pressed", "false");

    // Erneuter Klick auf den aktiven Status entfernt das Buch
    fireEvent.click(readBtn);
    await waitFor(() => expect(setReadingStatusMock).toHaveBeenLastCalledWith("OL100W", null));
    expect(setReadingStatusMock).toHaveBeenCalledTimes(2);
  });

  it("vergibt und entfernt Sternebewertungen über StarRating (UC-06)", async () => {
    render(<StarRating olid="OL100W" rating={4} />);

    expect(screen.getByText("Sehr gut")).toBeInTheDocument();
    const star5 = screen.getByRole("radio", { name: "5 Sterne" });
    fireEvent.click(star5);
    await waitFor(() => expect(setRatingMock).toHaveBeenCalledWith("OL100W", 5));

    cleanup();
    render(<StarRating olid="OL100W" rating={4} />);
    const star4 = screen.getByRole("radio", { name: "4 Sterne" });
    fireEvent.click(star4);
    await waitFor(() => expect(setRatingMock).toHaveBeenCalledWith("OL100W", null));
  });

  it("zeigt Fortschrittsbalken und Seitenzahl im ProgressForm an (UC-05)", () => {
    render(<ProgressForm olid="OL100W" currentPage={75} pageCount={300} />);
    expect(screen.getByText("Seite 75 von 300")).toBeInTheDocument();
    expect(screen.getByText("25 %")).toBeInTheDocument();
    expect(screen.getByLabelText("Aktuelle Seite")).toHaveValue(75);
  });

  it("zeigt bestehende Rezension in der Leseansicht und schaltet in den Bearbeitungsmodus um (UC-06)", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

    render(
      <ReviewForm
        olid="OL100W"
        review={{ body: "Spannende Geschichte.", published: true, updatedAt: new Date("2026-11-20T00:00:00Z") }}
      />,
    );

    expect(screen.getByText("Veröffentlicht")).toBeInTheDocument();
    expect(screen.getByText("Spannende Geschichte.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bearbeiten" }));
    expect(screen.getByLabelText("Rezension bearbeiten")).toHaveValue("Spannende Geschichte.");

    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
    fireEvent.click(screen.getByRole("button", { name: "Löschen" }));
    await waitFor(() => expect(deleteReviewMock).toHaveBeenCalledWith("OL100W"));

    confirmSpy.mockRestore();
  });

  it("steuert das Formular zum Festlegen und Ändern der Reading Challenge (UC-05)", () => {
    const { rerender } = render(<ChallengeForm year={2026} goal={null} />);
    expect(screen.getByLabelText("Wie viele Bücher willst du 2026 lesen?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ziel setzen" })).toBeInTheDocument();

    rerender(<ChallengeForm year={2026} goal={12} />);
    cleanup();
    render(<ChallengeForm year={2026} goal={12} />);
    expect(screen.getByRole("button", { name: "Ziel ändern" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ziel ändern" }));
    expect(screen.getByLabelText("Wie viele Bücher willst du 2026 lesen?")).toHaveValue(12);
  });
});
