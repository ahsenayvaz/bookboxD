// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PrivacyPage from "@/app/[lang]/datenschutz/page";
import KvkkPage from "@/app/[lang]/kvkk/page";

afterEach(() => cleanup());

describe("Datenschutz- und KVKK-Seiten (UC-03, NFA-02)", () => {
  it("rendert die deutsche Datenschutzerklärung mit allen Pflichtabschnitten und KVKK-Link", () => {
    render(<PrivacyPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Datenschutzerklärung" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /Verantwortlicher/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /Cookies/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /Öffentlich sichtbare Daten/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /Deine Rechte/ })).toBeInTheDocument();
    expect(screen.getByText(/bbd_session/)).toBeInTheDocument();
    expect(screen.getByText(/bcrypt-Hash/)).toBeInTheDocument();

    const kvkkLinks = screen.getAllByRole("link", { name: "KVKK-Aydınlatma Metni" });
    expect(kvkkLinks.length).toBeGreaterThanOrEqual(1);
    expect(kvkkLinks[0]).toHaveAttribute("href", "/kvkk");
  });

  it("rendert das türkische KVKK-Aydınlatma Metni mit Art.-11-Rechten und Link zur deutschen Fassung", () => {
    render(<KvkkPage />);

    expect(screen.getByRole("heading", { level: 1, name: "KVKK Aydınlatma Metni" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /Veri Sorumlusu/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /İlgili Kişinin Hakları \(KVKK md\. 11\)/ })).toBeInTheDocument();
    expect(screen.getByText(/6698 sayılı/)).toBeInTheDocument();

    const deLink = screen.getByRole("link", { name: "Datenschutzerklärung" });
    expect(deLink).toHaveAttribute("href", "/datenschutz");
  });

  it("beschreibt den KI-Assistenten in der Datenschutzerklärung (ID-31)", () => {
    render(<PrivacyPage />);

    const heading = screen.getByRole("heading", { level: 2, name: /KI-Assistent/ });
    expect(heading).toHaveAttribute("id", "ki-assistent");
    expect(screen.getByText(/OpenRouter, Inc\./)).toBeInTheDocument();
    expect(screen.getByText(/Google LLC/)).toBeInTheDocument();
    expect(screen.getByText(/Anthropic PBC/)).toBeInTheDocument();
    expect(screen.getByText(/Art\. 49 Abs\. 1 lit\. a DSGVO/)).toBeInTheDocument();
    expect(screen.getByText(/Art\. 6 Abs\. 1 lit\. a DSGVO/)).toBeInTheDocument();
    expect(screen.getByText(/speichert deine Unterhaltungen nicht/)).toBeInTheDocument();
    expect(screen.getByText(/Passwort, Benutzername und Profildaten werden nicht übermittelt/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "KI-Assistent" })).toHaveAttribute("href", "/assistent");
  });

  it("beschreibt den KI-Assistenten im KVKK-Aydınlatma Metni (ID-31)", () => {
    render(<KvkkPage />);

    expect(screen.getByRole("heading", { level: 2, name: /Yapay Zekâ Asistanı/ })).toBeInTheDocument();
    expect(screen.getByText(/OpenRouter, Inc\./)).toBeInTheDocument();
    expect(screen.getByText(/KVKK md\. 9 kapsamında açık/)).toBeInTheDocument();
    expect(screen.getByText(/sohbetlerinizi saklamaz/)).toBeInTheDocument();
    expect(screen.getByText(/şifreniz, kullanıcı adınız ve profil bilgileriniz aktarılmaz/)).toBeInTheDocument();
  });
});
