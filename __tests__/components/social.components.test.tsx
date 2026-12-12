// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const followUserMock = vi.fn();
const unfollowUserMock = vi.fn();

vi.mock("@/actions/social", () => ({
  followUser: (...args: unknown[]) => followUserMock(...args),
  unfollowUser: (...args: unknown[]) => unfollowUserMock(...args),
}));

import { FollowButton } from "@/components/FollowButton";
import { SimilarReaders } from "@/components/SimilarReaders";

afterEach(() => cleanup());

beforeEach(() => {
  followUserMock.mockReset().mockResolvedValue({});
  unfollowUserMock.mockReset().mockResolvedValue({});
});

describe("Folgen-Button und ähnliche Leser (ID-16, ID-30)", () => {
  it("folgt einem Leser per Klick", async () => {
    render(<FollowButton username="leser_2" following={false} />);

    const button = screen.getByRole("button", { name: "leser_2 folgen" });
    expect(button).toHaveTextContent("Folgen");
    fireEvent.click(button);

    await waitFor(() => expect(followUserMock).toHaveBeenCalledWith("leser_2"));
    expect(unfollowUserMock).not.toHaveBeenCalled();
  });

  it("entfolgt einem Leser, dem man bereits folgt", async () => {
    render(<FollowButton username="leser_2" following />);

    fireEvent.click(screen.getByRole("button", { name: "leser_2 entfolgen" }));

    await waitFor(() => expect(unfollowUserMock).toHaveBeenCalledWith("leser_2"));
    expect(followUserMock).not.toHaveBeenCalled();
  });

  it("zeigt Fehlermeldungen der Action an", async () => {
    followUserMock.mockResolvedValueOnce({ error: "Du kannst dir nicht selbst folgen." });
    render(<FollowButton username="leser_1" following={false} />);

    fireEvent.click(screen.getByRole("button", { name: "leser_1 folgen" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Du kannst dir nicht selbst folgen.");
    // Optimistischer Zustand springt nach dem Fehler zurück
    await waitFor(() => expect(screen.getByRole("button", { name: "leser_1 folgen" })).toBeEnabled());
  });

  it("listet ähnliche Leser mit gemeinsamen Büchern und Folgen-Button", () => {
    render(
      <SimilarReaders
        readers={[
          {
            id: "user_2",
            username: "leser_2",
            avatarUrl: null,
            sharedCount: 4,
            sharedBooks: [
              { olid: "OL1W", title: "Momo" },
              { olid: "OL2W", title: "Krabat" },
            ],
          },
          { id: "user_3", username: "leser_3", avatarUrl: null, sharedCount: 1, sharedBooks: [{ olid: "OL1W", title: "Momo" }] },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "leser_2" })).toHaveAttribute("href", "/u/leser_2");
    expect(screen.getByText("gemeinsame Bücher")).toBeInTheDocument();
    expect(screen.getByText("gemeinsames Buch")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Krabat" })).toHaveAttribute("href", "/book/OL2W");
    expect(screen.getByText(/und 2 weitere/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "leser_3 folgen" })).toBeInTheDocument();
  });

  it("zeigt einen Hinweis, solange es keine Vorschläge gibt", () => {
    render(<SimilarReaders readers={[]} />);
    expect(screen.getByText(/Noch keine Vorschläge/)).toBeInTheDocument();
  });
});
