"use client";

import { useActionState } from "react";
import { requestPasswordReset } from "@/actions/password-reset";
import { FieldError, FormAlert } from "@/components/FormMessages";
import { SubmitButton } from "@/components/SubmitButton";
import { useI18n } from "@/i18n/client";

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(requestPasswordReset, undefined);
  const errors = state?.fieldErrors;
  const { t } = useI18n();

  return (
    <form action={formAction} className="space-y-4">
      <FormAlert error={state?.error} success={state?.success} />

      <div>
        <label htmlFor="email" className="field-label">
          {t.auth.email}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state?.values?.email}
          aria-invalid={!!errors?.email}
          aria-describedby="email-error"
          className="field"
        />
        <FieldError id="email-error" errors={errors?.email} />
      </div>

      <SubmitButton pendingText={t.auth.sending} className="btn-primary mt-2 w-full py-3">
        {t.auth.sendLink}
      </SubmitButton>
    </form>
  );
}
