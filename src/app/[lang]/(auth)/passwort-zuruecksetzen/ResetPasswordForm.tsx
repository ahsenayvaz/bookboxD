"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPassword } from "@/actions/password-reset";
import { FieldError, FormAlert } from "@/components/FormMessages";
import { SubmitButton } from "@/components/SubmitButton";
import { useI18n } from "@/i18n/client";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(resetPassword, undefined);
  const errors = state?.fieldErrors;
  const { t } = useI18n();

  return (
    <form action={formAction} className="space-y-4">
      <FormAlert error={state?.error} />
      {/* Die einzige Fehlermeldung ohne Feldbezug: Link inzwischen abgelaufen oder schon benutzt */}
      {state?.error && (
        <p className="text-sm">
          <Link
            href="/passwort-vergessen"
            className="font-semibold text-terracotta-deep underline-offset-2 hover:underline"
          >
            {t.auth.requestNewLink}
          </Link>
        </p>
      )}

      <input type="hidden" name="token" value={token} />

      <div>
        <label htmlFor="password" className="field-label">
          {t.auth.newPassword} <span className="font-normal text-ink-soft/70 not-italic">{t.auth.passwordHint}</span>
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          aria-invalid={!!errors?.password}
          aria-describedby="password-error"
          className="field"
        />
        <FieldError id="password-error" errors={errors?.password} />
      </div>

      <div>
        <label htmlFor="confirmPassword" className="field-label">
          {t.auth.confirmPassword}
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          aria-invalid={!!errors?.confirmPassword}
          aria-describedby="confirmPassword-error"
          className="field"
        />
        <FieldError id="confirmPassword-error" errors={errors?.confirmPassword} />
      </div>

      <SubmitButton pendingText={t.auth.savingPassword} className="btn-primary mt-2 w-full py-3">
        {t.auth.savePassword}
      </SubmitButton>
    </form>
  );
}
