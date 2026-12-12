// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { requestPasswordResetMock, resetPasswordMock } = vi.hoisted(() => ({
  requestPasswordResetMock: vi.fn(),
  resetPasswordMock: vi.fn(),
}));

vi.mock("@/actions/password-reset", () => ({
  requestPasswordReset: requestPasswordResetMock,
  resetPassword: resetPasswordMock,
}));

vi.mock("@/actions/auth", () => ({
  login: vi.fn(),
}));

import { LoginForm } from "@/app/[lang]/(auth)/login/LoginForm";
import { ForgotPasswordForm } from "@/app/[lang]/(auth)/passwort-vergessen/ForgotPasswordForm";
import { ResetPasswordForm } from "@/app/[lang]/(auth)/passwort-zuruecksetzen/ResetPasswordForm";
import { I18nProvider } from "@/i18n/client";

afterEach(() => cleanup());

describe("Passwort vergessen – Formulare", () => {
  it("verlinkt im Anmeldeformular auf „Passwort vergessen?“", () => {
    render(<LoginForm />);

    expect(screen.getByRole("link", { name: "Passwort vergessen?" })).toHaveAttribute("href", "/passwort-vergessen");
  });

  it("rendert das Formular mit Pflichtfeld für die E-Mail-Adresse", () => {
    render(<ForgotPasswordForm />);

    const email = screen.getByLabelText("E-Mail-Adresse");
    expect(email).toHaveAttribute("type", "email");
    expect(email).toHaveAttribute("autocomplete", "email");
    expect(email).toBeRequired();
    expect(screen.getByRole("button", { name: "Link senden" })).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("zeigt nach dem Absenden die neutrale Bestätigung", async () => {
    const neutral = "Falls ein Konto mit dieser E-Mail existiert, haben wir dir einen Link geschickt.";
    requestPasswordResetMock.mockResolvedValueOnce({ success: neutral });
    render(<ForgotPasswordForm />);

    fireEvent.change(screen.getByLabelText("E-Mail-Adresse"), { target: { value: "leserin@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Link senden" }));

    expect(await screen.findByRole("status")).toHaveTextContent(neutral);
    const formData = requestPasswordResetMock.mock.calls[0][1] as FormData;
    expect(formData.get("email")).toBe("leserin@example.com");
  });

  it("zeigt Feldfehler und behält die Eingabe", async () => {
    requestPasswordResetMock.mockResolvedValueOnce({
      fieldErrors: { email: ["Bitte gib eine gültige E-Mail-Adresse ein."] },
      values: { email: "kaputt" },
    });
    render(<ForgotPasswordForm />);

    // Absenden ohne die Browser-Validierung (required), wie es ein Skript könnte
    fireEvent.submit(screen.getByRole("button", { name: "Link senden" }).closest("form")!);

    expect(await screen.findByText("Bitte gib eine gültige E-Mail-Adresse ein.")).toHaveAttribute("id", "email-error");
    expect(screen.getByLabelText("E-Mail-Adresse")).toHaveValue("kaputt");
    expect(screen.getByLabelText("E-Mail-Adresse")).toHaveAttribute("aria-invalid", "true");
  });

  it("ist auf Englisch übersetzt", () => {
    render(
      <I18nProvider locale="en">
        <ForgotPasswordForm />
      </I18nProvider>,
    );

    expect(screen.getByLabelText("Email address")).toBeRequired();
    expect(screen.getByRole("button", { name: "Send link" })).toBeEnabled();
  });

  it("rendert das Formular für das neue Passwort mit verstecktem Token", () => {
    const { container } = render(<ResetPasswordForm token="abc123" />);

    const password = screen.getByLabelText(/^Neues Passwort \(mind/);
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "new-password");
    expect(password).toHaveAttribute("minlength", "8");
    expect(password).toHaveAttribute("maxlength", "72");
    expect(screen.getByLabelText("Neues Passwort wiederholen")).toBeRequired();
    expect(container.querySelector('input[type="hidden"][name="token"]')).toHaveValue("abc123");
    expect(screen.getByRole("button", { name: "Passwort speichern" })).toBeEnabled();
  });

  it("bietet bei abgelaufenem Link an, einen neuen anzufordern", async () => {
    resetPasswordMock.mockResolvedValueOnce({ error: "Dieser Link ist ungültig oder abgelaufen." });
    render(<ResetPasswordForm token="abc123" />);

    fireEvent.change(screen.getByLabelText(/^Neues Passwort \(mind/), { target: { value: "NeuesPasswort1" } });
    fireEvent.change(screen.getByLabelText("Neues Passwort wiederholen"), { target: { value: "NeuesPasswort1" } });
    fireEvent.click(screen.getByRole("button", { name: "Passwort speichern" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Dieser Link ist ungültig oder abgelaufen.");
    expect(screen.getByRole("link", { name: "Neuen Link anfordern" })).toHaveAttribute("href", "/passwort-vergessen");
    const formData = resetPasswordMock.mock.calls[0][1] as FormData;
    expect(formData.get("token")).toBe("abc123");
    expect(formData.get("password")).toBe("NeuesPasswort1");
    expect(formData.get("confirmPassword")).toBe("NeuesPasswort1");
  });
});
