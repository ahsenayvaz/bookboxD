"use client";

import { useEffect } from "react";
import { useI18n } from "@/i18n/client";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useI18n();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="font-hand text-3xl text-ember">{t.error.kicker}</p>
      <h1 className="mt-1 font-serif text-4xl font-semibold text-cream">{t.error.title}</h1>
      <p className="mt-4 text-sand">{t.error.text}</p>
      <button type="button" onClick={() => retry()} className="btn-primary mt-8">
        {t.error.retry}
      </button>
    </div>
  );
}
