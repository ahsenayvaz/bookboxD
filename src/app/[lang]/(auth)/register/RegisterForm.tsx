"use client";

import Link from "next/link";
import { useActionState } from "react";
import { register } from "@/actions/auth";
import { FieldError, FormAlert } from "@/components/FormMessages";
import { SubmitButton } from "@/components/SubmitButton";
import { useI18n } from "@/i18n/client";

export function RegisterForm() {
  const [state, formAction] = useActionState(register, undefined);
  const errors = state?.fieldErrors;
  const { t } = useI18n();

  return (
    <form action={formAction} className="space-y-4">
      <FormAlert error={state?.error} />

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

      <div>
        <label htmlFor="username" className="field-label">
          {t.auth.username}
        </label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          required
          minLength={3}
          maxLength={20}
          pattern="[A-Za-z0-9_]+"
          defaultValue={state?.values?.username}
          aria-invalid={!!errors?.username}
          aria-describedby="username-error"
          className="field"
        />
        <FieldError id="username-error" errors={errors?.username} />
      </div>

      <div>
        <label htmlFor="password" className="field-label">
          {t.auth.password} <span className="font-normal text-ink-soft/70 not-italic">{t.auth.passwordHint}</span>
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
        <label className="flex items-start gap-2.5 text-[13px] leading-relaxed text-ink-soft">
          <input
            name="privacy"
            type="checkbox"
            required
            aria-describedby="privacy-error"
            className="mt-0.5 h-4 w-4 shrink-0 accent-terracotta"
          />
          <span>
            {t.auth.privacyBefore}{" "}
            <Link href="/datenschutz" target="_blank" className="font-medium text-terracotta-deep underline decoration-terracotta/40 underline-offset-2 hover:decoration-terracotta">
              {t.auth.privacyLink}
            </Link>{" "}
            {t.auth.privacyAnd}{" "}
            <Link href="/kvkk" target="_blank" className="font-medium text-terracotta-deep underline decoration-terracotta/40 underline-offset-2 hover:decoration-terracotta">
              {t.auth.kvkkLink}
            </Link>
            {t.auth.privacyAfter}
          </span>
        </label>
        <FieldError id="privacy-error" errors={errors?.privacy} />
      </div>

      <SubmitButton pendingText={t.auth.creating} className="btn-primary mt-2 w-full py-3">
        {t.auth.register}
      </SubmitButton>
    </form>
  );
}
