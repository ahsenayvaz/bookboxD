"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ensureBook } from "@/lib/books";
import { currentMonthKey } from "@/lib/community";
import { getCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { OLID_PATTERN } from "@/lib/openlibrary";

export type VoteResult = { error?: string; success?: string };

// ID-27: Stimme für das Buch des Monats abgeben – eine Stimme pro Nutzer und Monat (Europe/Istanbul).
// Wer erneut abstimmt, verschiebt seine Stimme auf das neue Buch.
export async function voteForBook(olid: string): Promise<VoteResult> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (typeof olid !== "string" || !OLID_PATTERN.test(olid)) {
    return { error: "Dieses Buch konnten wir nicht finden." };
  }

  const month = currentMonthKey();
  const book = await ensureBook(olid);
  if (!book) return { error: "Dieses Buch konnten wir nicht finden." };

  const existing = await prisma.bookVote.findUnique({
    where: { userId_month: { userId: user.id, month } },
    select: { bookId: true },
  });
  // Erneute Stimme für dasselbe Buch nicht speichern – sonst würde der Zeitpunkt für den Gleichstand verschoben
  if (existing?.bookId === book.id) {
    return { success: `Deine Stimme für „${book.title}“ ist bereits gezählt.` };
  }

  await prisma.bookVote.upsert({
    where: { userId_month: { userId: user.id, month } },
    create: { userId: user.id, bookId: book.id, month },
    update: { bookId: book.id },
  });

  refresh();
  return {
    success: existing
      ? `Deine Stimme ist zu „${book.title}“ umgezogen.`
      : `Danke! Deine Stimme für „${book.title}“ ist gezählt.`,
  };
}

// ID-27: eigene Stimme des laufenden Monats zurückziehen
export async function withdrawVote(): Promise<VoteResult> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { count } = await prisma.bookVote.deleteMany({ where: { userId: user.id, month: currentMonthKey() } });
  if (count === 0) return { error: "Du hast in diesem Monat noch nicht abgestimmt." };

  refresh();
  return { success: "Deine Stimme wurde zurückgezogen." };
}
