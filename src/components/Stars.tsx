import { DEFAULT_LOCALE, dictionaries, formatNumber, type Locale } from "@/i18n";

// Sterneanzeige 0–5 mit anteiliger Füllung (z. B. für Durchschnittsbewertungen)
export function Stars({
  value,
  className = "",
  locale = DEFAULT_LOCALE,
}: {
  value: number;
  className?: string;
  locale?: Locale;
}) {
  const percent = Math.max(0, Math.min(5, value)) * 20;
  return (
    <span
      className={`relative inline-block leading-none tracking-[0.12em] text-line ${className}`}
      role="img"
      aria-label={dictionaries[locale].rating.average(formatNumber(value, locale, { maximumFractionDigits: 1 }))}
    >
      ★★★★★
      <span
        className="absolute inset-0 overflow-hidden text-honey drop-shadow-[0_0_6px_rgb(230_180_90/0.45)]"
        style={{ width: `${percent}%` }}
        aria-hidden
      >
        ★★★★★
      </span>
    </span>
  );
}
