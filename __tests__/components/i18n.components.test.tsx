// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { setLocaleMock } = vi.hoisted(() => ({ setLocaleMock: vi.fn() }));

// Umschalter und Auswahl rufen setLocale auf (Cookie + Neuladen). Für die Komponententests wird nur
// der Aufruf geprüft; setLocale selbst testet ein eigener Block mit der echten Implementierung.
vi.mock("@/i18n/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/i18n/client")>();
  return { ...actual, setLocale: (...args: Parameters<typeof actual.setLocale>) => setLocaleMock(...args) };
});

vi.mock("@/actions/auth", () => ({
  login: vi.fn(),
  register: vi.fn(),
}));

import { LoginForm } from "@/app/[lang]/(auth)/login/LoginForm";
import { RegisterForm } from "@/app/[lang]/(auth)/register/RegisterForm";
import PrivacyPage from "@/app/[lang]/datenschutz/page";
import KvkkPage from "@/app/[lang]/kvkk/page";
import { LanguageSelect } from "@/components/LanguageSelect";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { I18nProvider, useI18n } from "@/i18n/client";
import type { Locale } from "@/i18n/locale";

const inLocale = (locale: Locale, ui: React.ReactNode) => render(<I18nProvider locale={locale}>{ui}</I18nProvider>);

beforeEach(() => {
  setLocaleMock.mockReset();
  document.cookie = "bbd_theme=; Max-Age=0; Path=/";
});

afterEach(() => cleanup());

describe("LanguageSwitcher (ID-25)", () => {
  it("zeigt auf Deutsch das Kürzel EN mit zugänglichem Namen", () => {
    render(<LanguageSwitcher />);

    const button = screen.getByRole("button", { name: "Sprache wechseln: English" });
    expect(button).toHaveTextContent("en");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("title", "Sprache wechseln: English");
    expect(button).toHaveAttribute("lang", "en");
    expect(button).toHaveAttribute("data-locale", "de");
  });

  it("wechselt per Klick auf Englisch", () => {
    render(<LanguageSwitcher />);
    fireEvent.click(screen.getByRole("button", { name: "Sprache wechseln: English" }));
    expect(setLocaleMock).toHaveBeenCalledWith("en");
  });

  it("bietet auf Englisch den Wechsel zurück zu Deutsch an", () => {
    inLocale("en", <LanguageSwitcher />);

    const button = screen.getByRole("button", { name: "Change language: Deutsch" });
    expect(button).toHaveTextContent("de");
    fireEvent.click(button);
    expect(setLocaleMock).toHaveBeenCalledWith("de");
  });
});

describe("LanguageSelect (ID-25)", () => {
  it("zeigt die aktuelle Sprache und beide Optionen in ihrer eigenen Sprache", () => {
    render(<LanguageSelect />);

    const select = screen.getByLabelText("Sprache");
    expect(select).toHaveValue("de");
    expect(screen.getByRole("option", { name: "Deutsch" })).toHaveAttribute("lang", "de");
    expect(screen.getByRole("option", { name: "English" })).toHaveAttribute("lang", "en");
    expect(select).toHaveAccessibleDescription(/nur in diesem Browser gespeichert/);
  });

  it("speichert eine neue Wahl, ignoriert aber die bereits aktive Sprache", () => {
    render(<LanguageSelect />);
    const select = screen.getByLabelText("Sprache");

    fireEvent.change(select, { target: { value: "de" } });
    expect(setLocaleMock).not.toHaveBeenCalled();

    fireEvent.change(select, { target: { value: "en" } });
    expect(setLocaleMock).toHaveBeenCalledWith("en");
  });

  it("ist auf Englisch beschriftet", () => {
    inLocale("en", <LanguageSelect />);
    expect(screen.getByLabelText("Language")).toHaveValue("en");
    expect(screen.getByText(/only stored in this browser/)).toBeInTheDocument();
  });
});

describe("Englische Oberfläche (ID-25)", () => {
  it("rendert das Anmeldeformular auf Englisch", () => {
    inLocale("en", <LoginForm />);

    expect(screen.getByLabelText("Email or username")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
    expect(screen.queryByText("Anmelden")).not.toBeInTheDocument();
  });

  it("rendert das Registrierungsformular mit englischen Links zu den Rechtstexten", () => {
    inLocale("en", <RegisterForm />);

    expect(screen.getByRole("button", { name: "Sign up" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "privacy policy (German)" })).toHaveAttribute("href", "/datenschutz");
    expect(screen.getByRole("link", { name: "KVKK notice (Turkish)" })).toHaveAttribute("href", "/kvkk");
  });

  it("beschriftet den Farbschema-Umschalter auf Englisch", () => {
    inLocale("en", <ThemeToggle />);
    expect(screen.getByRole("button", { name: "Colour scheme: Dark. Switch to Light" })).toBeInTheDocument();
  });

  it("liefert ohne Provider Deutsch und mit Provider die gewählte Sprache", () => {
    function Probe() {
      const { locale, t } = useI18n();
      return (
        <p>
          {locale}: {t.header.books}
        </p>
      );
    }
    render(<Probe />);
    expect(screen.getByText("de: Bücher")).toBeInTheDocument();
    cleanup();
    inLocale("en", <Probe />);
    expect(screen.getByText("en: Books")).toBeInTheDocument();
  });
});

describe("Rechtstexte bleiben in ihrer Sprache (ID-25)", () => {
  it("zeigt auf Deutsch keinen Sprachhinweis", () => {
    render(<PrivacyPage />);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("zeigt auf Englisch einen Hinweis über der deutschen Datenschutzerklärung", () => {
    inLocale("en", <PrivacyPage />);

    expect(screen.getByRole("note")).toHaveTextContent("This privacy policy is only available in German.");
    expect(screen.getByRole("note")).toHaveAttribute("lang", "en");
    // Der Rechtstext selbst bleibt Deutsch
    expect(screen.getByRole("heading", { level: 1, name: "Datenschutzerklärung" })).toBeInTheDocument();
    expect(screen.getByText(/bbd_locale/)).toBeInTheDocument();
  });

  it("zeigt auf Englisch einen Hinweis über dem türkischen KVKK-Text mit Link zur deutschen Fassung", () => {
    inLocale("en", <KvkkPage />);

    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("only available in Turkish");
    expect(note.querySelector("a")).toHaveAttribute("href", "/datenschutz");
    expect(screen.getByRole("heading", { level: 1, name: "KVKK Aydınlatma Metni" })).toBeInTheDocument();
  });
});

describe("setLocale (ID-25)", () => {
  it("speichert die Sprache im Cookie und lädt die Seite neu", async () => {
    const { setLocale } = await vi.importActual<typeof import("@/i18n/client")>("@/i18n/client");
    const reload = vi.fn();

    setLocale("en", reload);
    expect(document.cookie).toContain("bbd_locale=en");
    expect(reload).toHaveBeenCalledTimes(1);

    setLocale("de", reload);
    expect(document.cookie).toContain("bbd_locale=de");
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
