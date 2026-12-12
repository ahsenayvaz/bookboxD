// Sichtbare Ladeanzeige (NFA-05): ein Buch, dessen Seiten umgeblättert werden
import { de } from "@/i18n/de";

export function Loading({ label = de.loading.default }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-4 py-20">
      <div className="loader-book" aria-hidden>
        <span className="loader-page" />
        <span className="loader-page" />
        <span className="loader-page" />
      </div>
      <span className="font-hand text-xl text-tan">{label}</span>
    </div>
  );
}
