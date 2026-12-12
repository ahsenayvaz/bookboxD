"use server";

import { z } from "zod";
import { getActionLocale } from "@/i18n/action";
import { OLID_PATTERN } from "@/lib/openlibrary";
import { getTeasers, TEASER_BATCH } from "@/lib/recommendations";
import type { Teaser } from "@/lib/teaser";

// ID-28: Teaser für weitere Blind-Date-Runden. Die erste Runde rendert der Server direkt mit;
// für jede weitere Runde lädt der Client hier vorab das nächste Paar (siehe BlindDate.tsx).
// Titel und Autor:innen kommen vom Client und dienen nur dazu, sie im Teaser zu maskieren.
const booksSchema = z
  .array(
    z.object({
      olid: z.string().regex(OLID_PATTERN),
      title: z.string().max(300),
      authors: z.array(z.string().max(200)).max(5),
    }),
  )
  .max(TEASER_BATCH);

export async function loadBlindDateTeasers(books: unknown): Promise<Record<string, Teaser>> {
  const parsed = booksSchema.safeParse(books);
  if (!parsed.success || parsed.data.length === 0) return {};
  return getTeasers(parsed.data, await getActionLocale());
}
