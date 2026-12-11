import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { RegisterForm } from "./RegisterForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.registerTitle };
}

export default async function RegisterPage() {
  const { t } = await getI18n();

  return (
    <div className="motion-safe:animate-fade-in">
      <p className="font-hand text-2xl text-terracotta">{t.auth.registerKicker}</p>
      <h1 className="mt-1 mb-7 font-serif text-3xl font-semibold text-ink [font-variation-settings:'SOFT'_100]">
        {t.auth.registerHeading}
      </h1>
      <RegisterForm />
      <p className="mt-7 text-sm text-ink-soft">
        {t.auth.alreadyMember}{" "}
        <Link href="/login" className="font-semibold text-terracotta-deep underline-offset-2 hover:underline">
          {t.common.login}
        </Link>
      </p>
    </div>
  );
}
