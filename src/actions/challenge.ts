"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { currentYear } from "@/lib/stats";
import type { FormState } from "@/lib/validation";

const goalSchema = z.coerce
  .number({ error: "Bitte gib eine Zahl ein." })
  .int("Bitte gib eine ganze Zahl ein.")
  .min(1, "Dein Ziel sollte mindestens ein Buch sein.")
  .max(500, "Höchstens 500 Bücher pro Jahr.");

// ID-22: Persönliches Leseziel (Anzahl Bücher) für das laufende Jahr festlegen oder ändern
export async function setChallengeGoal(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = String(formData.get("goal") ?? "").trim();
  const parsed = goalSchema.safeParse(raw === "" ? undefined : raw);
  if (!parsed.success) {
    return { fieldErrors: { goal: [parsed.error.issues[0].message] }, values: { goal: raw } };
  }

  const year = currentYear();
  await prisma.readingChallenge.upsert({
    where: { userId_year: { userId: user.id, year } },
    create: { userId: user.id, year, goal: parsed.data },
    update: { goal: parsed.data },
  });

  refresh();
  return { success: "Leseziel gespeichert.", values: { goal: String(parsed.data) } };
}

export async function removeChallenge() {
  const user = await requireUser();
  await prisma.readingChallenge.deleteMany({ where: { userId: user.id, year: currentYear() } });
  refresh();
}
