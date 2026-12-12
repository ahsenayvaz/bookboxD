import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.forgotTitle };
}

export default async function ForgotPasswordPage() {
  const { t } = await getI18n();

  return (
    <div className="motion-safe:animate-fade-in">
      <p className="font-hand text-2xl text-terracotta">{t.auth.forgotKicker}</p>
      <h1 className="mt-1 mb-3 font-serif text-3xl font-semibold text-ink [font-variation-settings:'SOFT'_100]">
        {t.auth.forgotHeading}
      </h1>
      <p className="mb-7 text-sm text-ink-soft">{t.auth.forgotText}</p>
      <ForgotPasswordForm />
      <p className="mt-7 text-sm text-ink-soft">
        <Link href="/login" className="font-semibold text-terracotta-deep underline-offset-2 hover:underline">
          {t.auth.backToLogin}
        </Link>
      </p>
    </div>
  );
}
