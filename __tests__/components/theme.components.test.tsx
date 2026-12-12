// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ThemeSelect } from "@/components/ThemeSelect";
import { ThemeToggle } from "@/components/ThemeToggle";
import { readThemeCookie } from "@/lib/theme";

const html = () => document.documentElement;

beforeEach(() => {
  document.cookie = "bbd_theme=; Max-Age=0; Path=/";
  html().setAttribute("data-theme", "dark");
});

afterEach(() => cleanup());

describe("ThemeToggle (ID-26)", () => {
  it("hat einen zugänglichen Namen mit aktueller und nächster Wahl", () => {
    render(<ThemeToggle />);

    const button = screen.getByRole("button", { name: "Farbschema: Dunkel. Wechseln zu Hell" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("title", "Farbschema: Dunkel. Wechseln zu Hell");
    expect(button).toHaveAttribute("data-theme-choice", "dark");
  });

  it("wechselt reihum Dunkel → Hell → System → Dunkel, setzt data-theme und schreibt das Cookie", () => {
    render(<ThemeToggle />);

    fireEvent.click(screen.getByRole("button", { name: /Farbschema: Dunkel/ }));
    expect(html()).toHaveAttribute("data-theme", "light");
    expect(readThemeCookie(document.cookie)).toBe("light");
    expect(screen.getByRole("button", { name: "Farbschema: Hell. Wechseln zu System" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Farbschema: Hell/ }));
    expect(html()).toHaveAttribute("data-theme", "system");
    expect(readThemeCookie(document.cookie)).toBe("system");
    expect(screen.getByRole("button", { name: "Farbschema: System. Wechseln zu Dunkel" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Farbschema: System/ }));
    expect(html()).toHaveAttribute("data-theme", "dark");
    expect(readThemeCookie(document.cookie)).toBe("dark");
  });

  it("zeigt eine bereits gespeicherte Wahl an", () => {
    document.cookie = "bbd_theme=system; Path=/";
    html().setAttribute("data-theme", "system");
    render(<ThemeToggle />);

    expect(screen.getByRole("button", { name: "Farbschema: System. Wechseln zu Dunkel" })).toBeInTheDocument();
  });

  it("rendert serverseitig immer den Standard, damit die statische Hülle für alle gleich ist", () => {
    document.cookie = "bbd_theme=light; Path=/";
    const markup = renderToString(<ThemeToggle />);

    expect(markup).toContain('aria-label="Farbschema: Dunkel. Wechseln zu Hell"');
  });

  it("stellt data-theme wieder her, wenn React es beim erneuten Mounten entfernt hat (Strict Mode)", () => {
    document.cookie = "bbd_theme=light; Path=/";
    html().removeAttribute("data-theme");
    render(<ThemeToggle />);

    expect(html()).toHaveAttribute("data-theme", "light");
  });
});

describe("ThemeSelect in den Einstellungen (ID-26)", () => {
  it("bietet Dunkel, Hell und System an und zeigt die aktuelle Wahl", () => {
    document.cookie = "bbd_theme=light; Path=/";
    render(<ThemeSelect />);

    const select = screen.getByRole("combobox", { name: "Farbschema" });
    expect(select).toHaveValue("light");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Dunkel",
      "Hell",
      "System (wie dein Gerät)",
    ]);
    expect(select).toHaveAccessibleDescription(/Leseecke am Morgen/);
  });

  it("übernimmt eine neue Auswahl sofort und speichert sie", () => {
    render(<ThemeSelect />);

    fireEvent.change(screen.getByRole("combobox", { name: "Farbschema" }), { target: { value: "system" } });

    expect(html()).toHaveAttribute("data-theme", "system");
    expect(readThemeCookie(document.cookie)).toBe("system");
    expect(screen.getByRole("combobox", { name: "Farbschema" })).toHaveValue("system");
    expect(screen.getByText(/Folgt automatisch der Einstellung deines Geräts/)).toBeInTheDocument();
  });

  it("bleibt mit dem Header-Umschalter synchron", () => {
    render(
      <>
        <ThemeToggle />
        <ThemeSelect />
      </>,
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Farbschema: Dunkel/ }));
    });
    expect(screen.getByRole("combobox", { name: "Farbschema" })).toHaveValue("light");

    fireEvent.change(screen.getByRole("combobox", { name: "Farbschema" }), { target: { value: "dark" } });
    expect(screen.getByRole("button", { name: "Farbschema: Dunkel. Wechseln zu Hell" })).toBeInTheDocument();
  });
});
