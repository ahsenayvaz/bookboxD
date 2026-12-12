"use client";

import { useTransition } from "react";
import { setReadingStatus } from "@/actions/library";
import type { ReadingStatus } from "@/generated/prisma/enums";
import { useI18n } from "@/i18n/client";

const STATUS_OPTIONS: ReadingStatus[] = ["READING", "READ", "WANT_TO_READ"];

// ID-29: Buch in der eigenen Bibliothek in eine andere Liste verschieben oder entfernen
export function LibraryControls({ olid, title, status }: { olid: string; title: string; status: ReadingStatus }) {
  const [pending, startTransition] = useTransition();
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      <label className="sr-only" htmlFor={`status-${olid}`}>
        {t.library.listFor(title)}
      </label>
      <select
        id={`status-${olid}`}
        value={status}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as ReadingStatus;
          startTransition(() => setReadingStatus(olid, next));
        }}
        className="cursor-pointer rounded-full border border-ink/25 bg-parchment px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-terracotta focus:border-terracotta disabled:opacity-60"
      >
        {STATUS_OPTIONS.map((value) => (
          <option key={value} value={value}>
            {t.status[value]}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm(t.library.confirmRemove(title))) return;
          startTransition(() => setReadingStatus(olid, null));
        }}
        className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-[#8f2f1c]/10 hover:text-[#8f2f1c] disabled:opacity-60"
      >
        {t.library.remove}
      </button>
      {pending && (
        <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-terracotta border-r-transparent" />
      )}
    </div>
  );
}
