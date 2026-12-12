"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/client";

// ID-25: Die Rechtstexte bleiben in ihrer Originalsprache. In anderen Sprachen weist ein kurzer
// Hinweis darauf hin (Datenschutzerklärung nur Deutsch, KVKK-Text nur Türkisch).
export function LegalLanguageNote({ text }: { text: "privacy" | "kvkk" }) {
  const { locale, t } = useI18n();
  if (locale === "de") return null;

  return (
    <p
      role="note"
      lang={locale}
      className="mx-auto mb-4 max-w-3xl rounded-lg border border-honey/40 bg-honey/10 px-4 py-3 text-sm text-sand"
    >
      {text === "privacy" ? t.legal.privacyNote : t.legal.kvkkNote}
      {text === "kvkk" && (
        <>
          {" "}
          <Link href="/datenschutz" className="font-semibold text-ember hover:text-honey">
            {t.footer.privacy}
          </Link>
        </>
      )}
    </p>
  );
}
