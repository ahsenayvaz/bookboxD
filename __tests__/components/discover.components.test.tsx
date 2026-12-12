// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookSummary } from "@/lib/openlibrary";

const setReadingStatusMock = vi.fn();
const pushMock = vi.fn();

vi.mock("@/actions/library", () => ({
  setReadingStatus: (...args: unknown[]) => setReadingStatusMock(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  // Wie in Next.js: spiegelt die aktuelle URL (auch nach history.replaceState)
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { BlindDate } from "@/components/BlindDate";
import { DiscoverTabs } from "@/components/DiscoverTabs";
import { SwipeDeck } from "@/components/SwipeDeck";

function book(n: number, extra: Partial<BookSummary> = {}): BookSummary {
  return {
    olid: `OL${n}W`,
    title: `Buch ${n}`,
    authors: [`Autorin ${n}`],
    coverId: 100 + n,
    publishedYear: 1990 + n,
    pageCount: null,
    ...extra,
  };
}

const BOOKS = [book(1), book(2), book(3)];

afterEach(() => cleanup());

beforeEach(() => {
  setReadingStatusMock.mockReset().mockResolvedValue(undefined);
  pushMock.mockReset();
});

function topCardTitle() {
  return screen.getByTestId("swipe-card").querySelector("h3")?.textContent;
}

describe("Wischgeste für Buchempfehlungen (ID-24)", () => {
  it("setzt ein Buch per Button optimistisch auf „Will lesen“ und bestätigt es", async () => {
    render(<SwipeDeck books={BOOKS} loggedIn />);
    expect(topCardTitle()).toBe("Buch 1");
    expect(screen.getByText("Noch 3 Bücher im Stapel")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Will lesen" }));

    expect(topCardTitle()).toBe("Buch 2");
    expect(screen.getByRole("status")).toHaveTextContent("„Buch 1“ steht jetzt auf deiner Liste „Will lesen“.");
    await waitFor(() => expect(setReadingStatusMock).toHaveBeenCalledWith("OL1W", "WANT_TO_READ"));
  });

  it("überspringt per Button ohne Datenbankzugriff", () => {
    render(<SwipeDeck books={BOOKS} loggedIn />);
    fireEvent.click(screen.getByRole("button", { name: "Überspringen" }));

    expect(topCardTitle()).toBe("Buch 2");
    expect(screen.getByRole("status")).toHaveTextContent("„Buch 1“ übersprungen.");
    expect(setReadingStatusMock).not.toHaveBeenCalled();
  });

  it("lässt sich mit den Pfeiltasten bedienen und zeigt am Ende eine Zusammenfassung", async () => {
    render(<SwipeDeck books={BOOKS} loggedIn />);
    const deck = screen.getByRole("group", { name: "Buchempfehlungen" });
    deck.focus();

    fireEvent.keyDown(deck, { key: "ArrowRight" });
    fireEvent.keyDown(deck, { key: "ArrowLeft" });
    fireEvent.keyDown(deck, { key: "Enter" }); // keine Wirkung
    expect(topCardTitle()).toBe("Buch 3");
    fireEvent.keyDown(deck, { key: "ArrowLeft" });

    expect(screen.getByText("Stapel durchgeblättert!")).toBeInTheDocument();
    expect(screen.getByText("1 Buch gemerkt.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Zu „Will lesen“" })).toHaveAttribute("href", "/library?status=WANT_TO_READ");
    // Fokus wandert auf die Zusammenfassung, statt verloren zu gehen
    await waitFor(() => expect(screen.getByText("Stapel durchgeblättert!").parentElement).toHaveFocus());
    expect(setReadingStatusMock).toHaveBeenCalledTimes(1);

    // Übersprungene Bücher bleiben im Browser und lassen sich erneut ansehen
    fireEvent.click(screen.getByRole("button", { name: "Übersprungene noch einmal ansehen (2)" }));
    expect(topCardTitle()).toBe("Buch 2");
    await waitFor(() => expect(screen.getByRole("group", { name: "Buchempfehlungen" })).toHaveFocus());
  });

  it("wertet Wischgesten mit Maus/Touch über die Schwelle aus und federt kurze Bewegungen zurück", async () => {
    render(<SwipeDeck books={BOOKS} loggedIn />);

    let card = screen.getByTestId("swipe-card");
    fireEvent.pointerDown(card, { clientX: 200, pointerId: 1, button: 0, pointerType: "touch" });
    fireEvent.pointerMove(card, { clientX: 240, pointerId: 1, pointerType: "touch" });
    fireEvent.pointerUp(card, { clientX: 240, pointerId: 1, pointerType: "touch" });
    expect(topCardTitle()).toBe("Buch 1");

    card = screen.getByTestId("swipe-card");
    fireEvent.pointerDown(card, { clientX: 200, pointerId: 2, button: 0, pointerType: "mouse" });
    fireEvent.pointerMove(card, { clientX: 400, pointerId: 2, pointerType: "mouse" });
    fireEvent.pointerUp(card, { clientX: 400, pointerId: 2, pointerType: "mouse" });
    expect(topCardTitle()).toBe("Buch 2");
    await waitFor(() => expect(setReadingStatusMock).toHaveBeenCalledWith("OL1W", "WANT_TO_READ"));

    card = screen.getByTestId("swipe-card");
    fireEvent.pointerDown(card, { clientX: 300, pointerId: 3, button: 0, pointerType: "touch" });
    fireEvent.pointerMove(card, { clientX: 100, pointerId: 3, pointerType: "touch" });
    fireEvent.pointerUp(card, { clientX: 100, pointerId: 3, pointerType: "touch" });
    expect(topCardTitle()).toBe("Buch 3");
    expect(setReadingStatusMock).toHaveBeenCalledTimes(1);
  });

  it("legt das Buch zurück auf den Stapel, wenn das Speichern fehlschlägt", async () => {
    setReadingStatusMock.mockRejectedValueOnce(new Error("Netzwerkfehler"));
    render(<SwipeDeck books={BOOKS} loggedIn />);
    fireEvent.click(screen.getByRole("button", { name: "Will lesen" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("„Buch 1“ konnte nicht gemerkt werden"),
    );
    expect(topCardTitle()).toBe("Buch 1");
  });

  it("leitet Gäste beim Merken zur Anmeldung, Überspringen bleibt möglich", () => {
    render(<SwipeDeck books={BOOKS} loggedIn={false} />);
    expect(screen.getByRole("link", { name: /Will lesen/ })).toHaveAttribute("href", "/login");

    const deck = screen.getByRole("group", { name: "Buchempfehlungen" });
    fireEvent.keyDown(deck, { key: "ArrowRight" });
    expect(pushMock).toHaveBeenCalledWith("/login");
    expect(topCardTitle()).toBe("Buch 1");

    fireEvent.keyDown(deck, { key: "ArrowLeft" });
    expect(topCardTitle()).toBe("Buch 2");
    expect(setReadingStatusMock).not.toHaveBeenCalled();
  });

  it("zeigt einen Hinweis, wenn keine Empfehlungen vorliegen", () => {
    render(<SwipeDeck books={[]} loggedIn />);
    expect(screen.getByText("Gerade keine Empfehlungen")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Überspringen" })).not.toBeInTheDocument();
  });
});

describe("Blind Date mit einem Buch (ID-28)", () => {
  const POOL = [book(1), book(2, { publishedYear: 1850 }), book(3), book(4)];

  it("deckt verdeckte Bücher nacheinander per Klick auf", async () => {
    render(<BlindDate books={POOL} loggedIn />);

    // Vor dem Aufdecken sind Titel und Links verborgen, nur Hinweise sind sichtbar
    expect(screen.queryByRole("heading", { name: "Buch 1" })).not.toBeInTheDocument();
    expect(screen.getByText("Zum ersten Mal erschienen 1991")).toBeInTheDocument();
    expect(screen.getByText("Ein Klassiker aus dem 19. Jahrhundert oder früher")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Buch 1 aufdecken/ }));

    expect(screen.getByTestId("blind-date-card-1")).toHaveAttribute("data-revealed", "true");
    expect(screen.getByTestId("blind-date-card-2")).toHaveAttribute("data-revealed", "false");
    expect(screen.getByRole("heading", { name: "Buch 1" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Zum Buch.*Buch 1/ })).toHaveAttribute("href", "/book/OL1W");
    expect(screen.getByRole("status")).toHaveTextContent("Buch 1 aufgedeckt: „Buch 1“.");
    await waitFor(() => expect(screen.getByRole("heading", { name: "Buch 1" })).toHaveFocus());

    // Die zweite Karte lässt sich danach ebenfalls aufdecken
    fireEvent.click(screen.getByRole("button", { name: /Buch 2 aufdecken/ }));
    expect(screen.getByTestId("blind-date-card-2")).toHaveAttribute("data-revealed", "true");
    expect(screen.getByRole("heading", { name: "Buch 2" })).toBeInTheDocument();
  });

  it("setzt ein aufgedecktes Buch auf „Will lesen“", async () => {
    render(<BlindDate books={POOL} loggedIn />);
    fireEvent.click(screen.getByRole("button", { name: /Buch 2 aufdecken/ }));
    fireEvent.click(screen.getByRole("button", { name: "Will lesen: „Buch 2“" }));

    expect(screen.getByText("✓ Auf „Will lesen“")).toBeInTheDocument();
    await waitFor(() => expect(setReadingStatusMock).toHaveBeenCalledWith("OL2W", "WANT_TO_READ"));
  });

  it("behält die aufgedeckten Bücher, wenn die Seite nach dem Merken mit kleinerem Pool neu rendert", () => {
    const { rerender } = render(<BlindDate books={POOL} loggedIn />);
    fireEvent.click(screen.getByRole("button", { name: /Buch 1 aufdecken/ }));

    // refresh() nach setReadingStatus: Server liefert den Pool ohne das gemerkte Buch
    rerender(<BlindDate books={POOL.slice(1)} loggedIn />);
    expect(screen.getByRole("heading", { name: "Buch 1" })).toBeInTheDocument();

    cleanup();
    const deck = render(<SwipeDeck books={BOOKS} loggedIn />);
    fireEvent.click(screen.getByRole("button", { name: "Will lesen" }));
    deck.rerender(<SwipeDeck books={BOOKS.slice(1)} loggedIn />);
    expect(topCardTitle()).toBe("Buch 2");
    expect(screen.getByText("Noch 2 Bücher im Stapel")).toBeInTheDocument();
  });

  it("zieht mit „Neue Runde“ zwei neue verdeckte Bücher", async () => {
    render(<BlindDate books={POOL} loggedIn />);
    fireEvent.click(screen.getByRole("button", { name: /Buch 1 aufdecken/ }));
    fireEvent.click(screen.getByRole("button", { name: "Neue Runde" }));

    expect(screen.getByTestId("blind-date-card-1")).toHaveAttribute("data-revealed", "false");
    expect(screen.getByRole("status")).toHaveTextContent("Neue Runde");

    fireEvent.click(screen.getByRole("button", { name: /Buch 1 aufdecken/ }));
    fireEvent.click(screen.getByRole("button", { name: /Buch 2 aufdecken/ }));
    expect(screen.getByRole("heading", { name: "Buch 3" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Buch 4" })).toBeInTheDocument();

    // Nach dem letzten Paar beginnt der Pool von vorn
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Neue Runde" })));
    fireEvent.click(screen.getByRole("button", { name: /Buch 1 aufdecken/ }));
    expect(screen.getByRole("heading", { name: "Buch 1" })).toBeInTheDocument();
  });

  it("verweist Gäste zum Merken auf die Anmeldung und zeigt Hinweis bei zu kleinem Pool", () => {
    render(<BlindDate books={POOL} loggedIn={false} />);
    fireEvent.click(screen.getByRole("button", { name: /Buch 1 aufdecken/ }));
    expect(screen.getByRole("link", { name: "Anmelden & merken" })).toHaveAttribute("href", "/login");

    cleanup();
    render(<BlindDate books={[book(1)]} loggedIn />);
    expect(screen.getByText(/Für ein Blind Date fehlen gerade die Bücher/)).toBeInTheDocument();
  });
});

describe("Entdecken als Tabs: Wischen und Blind Date", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/entdecken");
  });

  function renderTabs() {
    return render(<DiscoverTabs swipe={<p>Wischstapel</p>} blindDate={<p>Zwei verdeckte Bücher</p>} />);
  }

  it("zeigt standardmäßig „Wischen“ und verbindet Tabs und Bereiche barrierefrei", () => {
    renderTabs();
    const tablist = screen.getByRole("tablist", { name: "Wie möchtest du entdecken?" });
    const [swipeTab, blindTab] = within(tablist).getAllByRole("tab");

    expect(swipeTab).toHaveAccessibleName("Wischen");
    expect(swipeTab).toHaveAttribute("aria-selected", "true");
    expect(swipeTab).toHaveAttribute("tabindex", "0");
    expect(blindTab).toHaveAccessibleName("Blind Date");
    expect(blindTab).toHaveAttribute("aria-selected", "false");
    expect(blindTab).toHaveAttribute("tabindex", "-1");

    const panel = screen.getByRole("tabpanel", { name: "Wischen" });
    expect(panel).toHaveTextContent("Wischstapel");
    expect(swipeTab).toHaveAttribute("aria-controls", panel.id);
    // Der andere Bereich bleibt gerendert (Stand bleibt erhalten), ist aber verborgen
    expect(screen.getByText("Zwei verdeckte Bücher")).not.toBeVisible();
  });

  it("öffnet den Tab aus der URL (?modus=blind-date)", () => {
    window.history.replaceState(null, "", "/entdecken?modus=blind-date");
    renderTabs();
    expect(screen.getByRole("tab", { name: "Blind Date" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Blind Date" })).toHaveTextContent("Zwei verdeckte Bücher");
    expect(screen.getByText("Wischstapel")).not.toBeVisible();
  });

  it("schreibt den gewählten Tab per Klick in die URL, ohne andere Parameter zu verlieren", () => {
    window.history.replaceState(null, "", "/entdecken?ref=start");
    const replaceSpy = vi.spyOn(window.history, "replaceState");
    renderTabs();

    fireEvent.click(screen.getByRole("tab", { name: "Blind Date" }));
    expect(screen.getByRole("tab", { name: "Blind Date" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Zwei verdeckte Bücher")).toBeVisible();
    expect(window.location.pathname).toBe("/entdecken");
    expect(window.location.search).toBe("?ref=start&modus=blind-date");

    fireEvent.click(screen.getByRole("tab", { name: "Wischen" }));
    expect(window.location.search).toBe("?ref=start");
    // Kein neuer Verlaufseintrag pro Tabwechsel
    expect(replaceSpy).toHaveBeenCalledTimes(2);
  });

  it("lässt sich mit Pfeiltasten, Pos1 und Ende bedienen (Fokus folgt der Auswahl)", () => {
    renderTabs();
    const swipeTab = screen.getByRole("tab", { name: "Wischen" });
    const blindTab = screen.getByRole("tab", { name: "Blind Date" });
    swipeTab.focus();

    fireEvent.keyDown(swipeTab, { key: "ArrowRight" });
    expect(blindTab).toHaveFocus();
    expect(blindTab).toHaveAttribute("aria-selected", "true");
    expect(window.location.search).toBe("?modus=blind-date");

    // Am Ende geht es wieder von vorn los
    fireEvent.keyDown(blindTab, { key: "ArrowRight" });
    expect(swipeTab).toHaveFocus();
    expect(window.location.search).toBe("");

    fireEvent.keyDown(swipeTab, { key: "ArrowLeft" });
    expect(blindTab).toHaveFocus();

    fireEvent.keyDown(blindTab, { key: "Home" });
    expect(swipeTab).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(swipeTab, { key: "End" });
    expect(blindTab).toHaveAttribute("aria-selected", "true");

    // Andere Tasten bleiben unberührt
    fireEvent.keyDown(blindTab, { key: "Enter" });
    expect(blindTab).toHaveAttribute("aria-selected", "true");
  });

  it("folgt Änderungen der URL von außen (z. B. Link auf ?modus=blind-date)", () => {
    const { rerender } = renderTabs();
    expect(screen.getByRole("tab", { name: "Wischen" })).toHaveAttribute("aria-selected", "true");

    window.history.replaceState(null, "", "/entdecken?modus=blind-date");
    rerender(<DiscoverTabs swipe={<p>Wischstapel</p>} blindDate={<p>Zwei verdeckte Bücher</p>} />);
    expect(screen.getByRole("tab", { name: "Blind Date" })).toHaveAttribute("aria-selected", "true");

    window.history.replaceState(null, "", "/entdecken?modus=unbekannt");
    rerender(<DiscoverTabs swipe={<p>Wischstapel</p>} blindDate={<p>Zwei verdeckte Bücher</p>} />);
    expect(screen.getByRole("tab", { name: "Wischen" })).toHaveAttribute("aria-selected", "true");
  });
});
