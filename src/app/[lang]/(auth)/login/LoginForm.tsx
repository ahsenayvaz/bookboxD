"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login } from "@/actions/auth";
import { FieldError, FormAlert } from "@/components/FormMessages";
import { SubmitButton } from "@/components/SubmitButton";
import { useI18n } from "@/i18n/client";

export function LoginForm() {
  const [state, formAction] = useActionState(login, undefined);
  const errors = state?.fieldErrors;
  const { t } = useI18n();

  return (
    <form action={formAction} className="space-y-4">
      <FormAlert error={state?.error} />

      <div>
        <label htmlFor="identifier" className="field-label">
          {t.auth.identifier}
        </label>
        <input
          id="identifier"
          name="identifier"
          autoComplete="username"
          required
          defaultValue={state?.values?.identifier}
          aria-invalid={!!errors?.identifier}
          aria-describedby="identifier-error"
          className="field"
        />
        <FieldError id="identifier-error" errors={errors?.identifier} />
      </div>

      <div>
        <label htmlFor="password" className="field-label">
          {t.auth.password}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={!!errors?.password}
          aria-describedby="password-error"
          className="field"
        />
        <FieldError id="password-error" errors={errors?.password} />
        <p className="mt-1.5 text-right text-sm">
          <Link
            href="/passwort-vergessen"
            className="font-medium text-terracotta-deep underline-offset-2 hover:underline"
          >
            {t.auth.forgotPassword}
          </Link>
        </p>
      </div>

      <SubmitButton pendingText={t.auth.loggingIn} className="btn-primary mt-2 w-full py-3">
        {t.common.login}
      </SubmitButton>
    </form>
  );
}
