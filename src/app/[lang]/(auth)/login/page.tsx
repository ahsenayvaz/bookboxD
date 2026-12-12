import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormAlert } from "@/components/FormMessages";
import { getI18n } from "@/i18n/server";
import { LoginForm } from "./LoginForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.loginTitle };
}

export default async function LoginPage({ searchParams }: PageProps<"/[lang]/login">) {
  const { t } = await getI18n();

  return (
    <div className="motion-safe:animate-fade-in">
      <p className="font-hand text-2xl text-terracotta">{t.auth.loginKicker}</p>
      <h1 className="mt-1 mb-7 font-serif text-3xl font-semibold text-ink [font-variation-settings:'SOFT'_100]">
        {t.auth.loginHeading}
      </h1>
      {/* Hinweis nach „Passwort zurücksetzen“ – liest die URL, daher außerhalb der statischen Hülle */}
      <Suspense fallback={null}>
        <ResetNotice searchParams={searchParams} />
      </Suspense>
      <LoginForm />
      <p className="mt-7 text-sm text-ink-soft">
        {t.auth.noAccount}{" "}
        <Link href="/register" className="font-semibold text-terracotta-deep underline-offset-2 hover:underline">
          {t.auth.takeSeat}
        </Link>
      </p>
    </div>
  );
}

async function ResetNotice({ searchParams }: Pick<PageProps<"/[lang]/login">, "searchParams">) {
  const [{ reset }, { t }] = await Promise.all([searchParams, getI18n()]);
  if (reset !== "1") return null;
  return (
    <div className="mb-5">
      <FormAlert success={t.auth.resetSuccess} />
    </div>
  );
}
