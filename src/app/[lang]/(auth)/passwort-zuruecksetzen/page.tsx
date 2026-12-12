import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { getI18n } from "@/i18n/server";
import { findValidResetToken } from "@/lib/password-reset";
import { ResetPasswordForm } from "./ResetPasswordForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  // Das Token steht in der URL – nicht per Referer an andere Seiten weitergeben
  return { title: t.auth.resetTitle, referrer: "no-referrer" };
}

export default async function ResetPasswordPage({ searchParams }: PageProps<"/[lang]/passwort-zuruecksetzen">) {
  const { t } = await getI18n();

  return (
    <div className="motion-safe:animate-fade-in">
      {/* Token aus der URL gegen die Datenbank prüfen – nur zur Laufzeit möglich */}
      <Suspense fallback={<Loading label={t.common.pending} />}>
        <ResetContent searchParams={searchParams} />
      </Suspense>
      <p className="mt-7 text-sm text-ink-soft">
        <Link href="/login" className="font-semibold text-terracotta-deep underline-offset-2 hover:underline">
          {t.auth.backToLogin}
        </Link>
      </p>
    </div>
  );
}

const headingClass = "mt-1 font-serif text-3xl font-semibold text-ink [font-variation-settings:'SOFT'_100]";

async function ResetContent({ searchParams }: Pick<PageProps<"/[lang]/passwort-zuruecksetzen">, "searchParams">) {
  const [{ token }, { t }] = await Promise.all([searchParams, getI18n()]);
  const value = typeof token === "string" ? token : "";
  const valid = value ? await findValidResetToken(value) : null;

  if (!valid) {
    return (
      <>
        <p className="font-hand text-2xl text-terracotta">{t.auth.resetInvalidKicker}</p>
        <h1 className={`${headingClass} mb-3`}>{t.auth.resetInvalidHeading}</h1>
        <p className="mb-7 text-sm text-ink-soft">{t.auth.resetInvalidText}</p>
        <Link href="/passwort-vergessen" className="btn-primary w-full py-3">
          {t.auth.requestNewLink}
        </Link>
      </>
    );
  }

  return (
    <>
      <p className="font-hand text-2xl text-terracotta">{t.auth.resetKicker}</p>
      <h1 className={`${headingClass} mb-7`}>{t.auth.resetHeading}</h1>
      <ResetPasswordForm token={value} />
    </>
  );
}
