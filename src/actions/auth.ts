"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { Dictionary } from "@/i18n";
import { getActionI18n } from "@/i18n/action";
import { prisma } from "@/lib/db";
import { createSession, deleteSession } from "@/lib/session";
import { type FormState, makePasswordSchema, makeUsernameSchema } from "@/lib/validation";

// NFA-01: Passwörter werden ausschließlich als bcrypt-Hash gespeichert
const BCRYPT_ROUNDS = 12;
// Wird verglichen, wenn der Nutzer nicht existiert – damit dauert jeder Login gleich lang
const DUMMY_HASH = "$2b$12$cp7Z5/vLcnsA9X3YBrdzQ.1LTv3w9QQXR2JgQCf7KB3XuqlldKqQC";

const registerSchema = (m: Dictionary["validation"]) =>
  z.object({
    email: z.string().trim().toLowerCase().pipe(z.email(m.email)),
    username: makeUsernameSchema(m),
    password: makePasswordSchema(m),
    privacy: z.literal("on", { error: m.privacy }),
  });

export async function register(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    email: String(formData.get("email") ?? ""),
    username: String(formData.get("username") ?? ""),
  };
  const { t } = await getActionI18n();
  const parsed = registerSchema(t.validation).safeParse({
    ...values,
    password: formData.get("password"),
    privacy: formData.get("privacy"),
  });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const { email, username, password } = parsed.data;
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  let userId: string;
  try {
    const user = await prisma.user.create({ data: { email, username, passwordHash } });
    userId = user.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      return {
        fieldErrors: taken
          ? { email: [t.validation.emailTaken] }
          : { username: [t.validation.usernameTaken] },
        values,
      };
    }
    throw e;
  }

  await createSession(userId);
  redirect(`/u/${username}`);
}

const loginSchema = (m: Dictionary["validation"]) =>
  z.object({
    identifier: z.string().trim().toLowerCase().min(1, m.identifierRequired),
    password: z.string().min(1, m.passwordRequired),
  });

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { identifier: String(formData.get("identifier") ?? "") };
  const { t } = await getActionI18n();
  const parsed = loginSchema(t.validation).safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const { identifier, password } = parsed.data;
  const user = await prisma.user.findUnique({
    where: identifier.includes("@") ? { email: identifier } : { username: identifier },
    select: { id: true, passwordHash: true },
  });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid) {
    return { error: t.validation.invalidCredentials, values };
  }

  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  await deleteSession();
  redirect("/");
}
