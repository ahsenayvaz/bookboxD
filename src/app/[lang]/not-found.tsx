import Link from "next/link";
import { getI18n } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();

  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center motion-safe:animate-fade-up">
      <p className="font-hand text-3xl text-ember">{t.notFound.kicker}</p>
      <h1 className="mt-1 font-serif text-4xl font-semibold text-cream [font-variation-settings:'SOFT'_100]">
        {t.notFound.title}
      </h1>
      <p className="mt-4 text-sand">{t.notFound.text}</p>
      <Link href="/" className="btn-primary mt-8">
        {t.notFound.back}
      </Link>
    </div>
  );
}
