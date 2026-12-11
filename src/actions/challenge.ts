"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { Dictionary } from "@/i18n";
import { getActionI18n } from "@/i18n/action";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { currentYear } from "@/lib/stats";
import type { FormState } from "@/lib/validation";

const goalSchema = (m: Dictionary["actions"]) =>
  z.coerce.number({ error: m.goalNumber }).int(m.goalInteger).min(1, m.goalMin).max(500, m.goalMax);

// ID-22: Persönliches Leseziel (Anzahl Bücher) für das laufende Jahr festlegen oder ändern
export async function setChallengeGoal(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = String(formData.get("goal") ?? "").trim();
  const { t } = await getActionI18n();
  const parsed = goalSchema(t.actions).safeParse(raw === "" ? undefined : raw);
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
  return { success: t.actions.goalSaved, values: { goal: String(parsed.data) } };
}

export async function removeChallenge() {
  const user = await requireUser();
  await prisma.readingChallenge.deleteMany({ where: { userId: user.id, year: currentYear() } });
  refresh();
}
