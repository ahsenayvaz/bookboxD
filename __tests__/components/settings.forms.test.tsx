// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { updateProfileMock, uploadAvatarMock, deleteAvatarMock, deleteAccountMock } = vi.hoisted(() => ({
  updateProfileMock: vi.fn(),
  uploadAvatarMock: vi.fn(),
  deleteAvatarMock: vi.fn(),
  deleteAccountMock: vi.fn(),
}));

vi.mock("@/actions/profile", () => ({
  updateProfile: updateProfileMock,
  uploadAvatar: uploadAvatarMock,
  deleteAvatar: deleteAvatarMock,
  deleteAccount: deleteAccountMock,
}));

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { AvatarForm, DeleteAccountForm, ProfileForm } from "@/app/[lang]/settings/forms";
import { I18nProvider } from "@/i18n/client";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// jsdom erlaubt bei Dateifeldern weder files noch value zu setzen – beides wie im Browser nachbilden
function selectFile(input: HTMLInputElement, file: File) {
  let value = `C:\\fakepath\\${file.name}`;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  Object.defineProperty(input, "value", {
    configurable: true,
    get: () => value,
    set: (v: string) => {
      value = v;
    },
  });
  fireEvent.change(input);
}

const fileOfSize = (name: string, type: string, bytes: number) => new File([new Uint8Array(bytes)], name, { type });

describe("Einstellungen – Profil bearbeiten (UC-02.1)", () => {
  it("rendert Benutzername, schreibgeschützte E-Mail und Kurzbeschreibung mit ihren Grenzen", () => {
    render(<ProfileForm username="buchfan_99" email="leserin@example.com" bio="Krimis am liebsten" />);

    const username = screen.getByLabelText("Benutzername");
    expect(username).toHaveValue("buchfan_99");
    expect(username).toBeRequired();
    expect(username).toHaveAttribute("minlength", "3");
    expect(username).toHaveAttribute("maxlength", "20");
    expect(username).toHaveAttribute("pattern", "[A-Za-z0-9_]+");

    const email = screen.getByLabelText(/^E-Mail-Adresse/);
    expect(email).toHaveValue("leserin@example.com");
    expect(email).toBeDisabled();

    const bio = screen.getByLabelText(/^Über mich/);
    expect(bio).toHaveValue("Krimis am liebsten");
    expect(bio).toHaveAttribute("maxlength", "300");
    expect(screen.getByRole("button", { name: "Änderungen speichern" })).toBeEnabled();
  });

  it("sendet die Änderungen an updateProfile und zeigt die Erfolgsmeldung", async () => {
    updateProfileMock.mockResolvedValueOnce({ success: "Profil gespeichert." });
    render(<ProfileForm username="buchfan_99" email="leserin@example.com" bio="" />);

    fireEvent.change(screen.getByLabelText("Benutzername"), { target: { value: "neuer_name" } });
    fireEvent.change(screen.getByLabelText(/^Über mich/), { target: { value: "Fantasy" } });
    fireEvent.click(screen.getByRole("button", { name: "Änderungen speichern" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Profil gespeichert.");
    const formData = updateProfileMock.mock.calls[0][1] as FormData;
    expect(formData.get("username")).toBe("neuer_name");
    expect(formData.get("bio")).toBe("Fantasy");
  });

  it("zeigt Feldfehler am Benutzernamen und behält die Eingaben", async () => {
    updateProfileMock.mockResolvedValueOnce({
      fieldErrors: { username: ["Dieser Benutzername ist bereits vergeben."] },
      values: { username: "vergeben", bio: "Meine Bio" },
    });
    render(<ProfileForm username="buchfan_99" email="leserin@example.com" bio="" />);

    fireEvent.submit(screen.getByRole("button", { name: "Änderungen speichern" }).closest("form")!);

    expect(await screen.findByText("Dieser Benutzername ist bereits vergeben.")).toHaveAttribute("id", "username-error");
    expect(screen.getByLabelText("Benutzername")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Benutzername")).toHaveValue("vergeben");
    expect(screen.getByLabelText(/^Über mich/)).toHaveValue("Meine Bio");
  });
});

describe("Einstellungen – Profilbild (UC-02.1)", () => {
  it("zeigt ohne Profilbild den Standardavatar und nur „Hochladen“", () => {
    render(<AvatarForm avatarUrl={null} />);

    expect(screen.getByRole("img", { name: "Aktuelles Profilbild" })).toBeInTheDocument();
    const input = screen.getByLabelText(/Bild auswählen/);
    expect(input).toHaveAttribute("type", "file");
    expect(input).toHaveAttribute("accept", "image/jpeg,image/png");
    expect(input).toBeRequired();
    expect(screen.getByRole("button", { name: "Hochladen" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Bild entfernen" })).not.toBeInTheDocument();
  });

  it("weist Bilder über 2 MB schon im Browser ab (Grenzwert 2 MB + 1 Byte)", () => {
    render(<AvatarForm avatarUrl={null} />);
    const input = screen.getByLabelText(/Bild auswählen/) as HTMLInputElement;

    selectFile(input, fileOfSize("gross.png", "image/png", 2 * 1024 * 1024 + 1));

    expect(screen.getByRole("alert")).toHaveTextContent("Das Bild darf höchstens 2 MB groß sein.");
    expect(input.value).toBe("");
    expect(screen.getByText("Bild auswählen")).toBeInTheDocument();
  });

  it("weist andere Formate als JPG und PNG ab", () => {
    render(<AvatarForm avatarUrl={null} />);
    const input = screen.getByLabelText(/Bild auswählen/) as HTMLInputElement;

    selectFile(input, fileOfSize("bild.webp", "image/webp", 1000));

    expect(screen.getByRole("alert")).toHaveTextContent("Nur JPG- oder PNG-Dateien sind erlaubt.");
    expect(input.value).toBe("");
  });

  it("nimmt ein PNG mit genau 2 MB an und zeigt den Dateinamen", () => {
    render(<AvatarForm avatarUrl={null} />);
    const input = screen.getByLabelText(/Bild auswählen/) as HTMLInputElement;

    selectFile(input, fileOfSize("profil.png", "image/png", 2 * 1024 * 1024));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("profil.png")).toBeInTheDocument();
  });

  it("zeigt die Fehlermeldung des Servers nach dem Hochladen", async () => {
    uploadAvatarMock.mockResolvedValueOnce({ error: "Die Datei ist kein gültiges Bild." });
    render(<AvatarForm avatarUrl={null} />);

    fireEvent.submit(screen.getByRole("button", { name: "Hochladen" }).closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent("Die Datei ist kein gültiges Bild.");
    expect(uploadAvatarMock).toHaveBeenCalledTimes(1);
  });

  it("bietet mit Profilbild „Bild ersetzen“ und „Bild entfernen“ an", async () => {
    render(<AvatarForm avatarUrl="/api/avatar/u1?v=1" />);

    expect(screen.getByRole("img", { name: "Aktuelles Profilbild" })).toHaveAttribute("src", "/api/avatar/u1?v=1");
    expect(screen.getByRole("button", { name: "Bild ersetzen" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Bild entfernen" }));

    await vi.waitFor(() => expect(deleteAvatarMock).toHaveBeenCalledTimes(1));
  });
});

describe("Einstellungen – Konto löschen (UC-02.3)", () => {
  it("verlangt das Passwort zur Bestätigung", () => {
    render(<DeleteAccountForm />);

    const password = screen.getByLabelText("Zur Bestätigung dein Passwort");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(password).toBeRequired();
    expect(screen.getByText(/werden dauerhaft gelöscht/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Konto endgültig löschen" })).toBeEnabled();
  });

  it("zeigt bei falschem Passwort eine Fehlermeldung", async () => {
    deleteAccountMock.mockResolvedValueOnce({ error: "Das Passwort ist falsch." });
    render(<DeleteAccountForm />);

    fireEvent.change(screen.getByLabelText("Zur Bestätigung dein Passwort"), { target: { value: "falsch123" } });
    fireEvent.click(screen.getByRole("button", { name: "Konto endgültig löschen" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Das Passwort ist falsch.");
    const formData = deleteAccountMock.mock.calls[0][1] as FormData;
    expect(formData.get("password")).toBe("falsch123");
  });

  it("ist auf Englisch übersetzt", () => {
    render(
      <I18nProvider locale="en">
        <DeleteAccountForm />
      </I18nProvider>,
    );

    expect(screen.getByRole("button", { name: /delete/i })).toBeEnabled();
  });
});
