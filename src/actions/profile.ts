"use server";

import bcrypt from "bcryptjs";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getActionI18n } from "@/i18n/action";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { deleteSession } from "@/lib/session";
import { type FormState, makeBioSchema, makeUsernameSchema } from "@/lib/validation";

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = {
    username: String(formData.get("username") ?? ""),
    bio: String(formData.get("bio") ?? ""),
  };
  const { t } = await getActionI18n();
  const parsed = z
    .object({ username: makeUsernameSchema(t.validation), bio: makeBioSchema(t.validation) })
    .safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { username: parsed.data.username, bio: parsed.data.bio || null },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { fieldErrors: { username: [t.validation.usernameTaken] }, values };
    }
    throw e;
  }

  refresh();
  return { success: t.actions.profileSaved, values: parsed.data };
}

// FA-02: nur JPG/PNG, Dateigröße begrenzt
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export async function uploadAvatar(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const { t } = await getActionI18n();
  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) return { error: t.actions.chooseImage };
  if (file.size > MAX_AVATAR_BYTES) return { error: t.actions.imageTooLarge };

  let data: Uint8Array<ArrayBuffer>;
  try {
    const input = Buffer.from(await file.arrayBuffer());
    // Format am Dateiinhalt prüfen, nicht nur an Endung/MIME-Typ
    const { format } = await sharp(input).metadata();
    if (format !== "jpeg" && format !== "png") {
      return { error: t.actions.imageType };
    }
    // Einheitlich 400×400 JPEG – Metadaten wie GPS-Daten werden dabei entfernt
    const output = await sharp(input)
      .rotate()
      .resize(400, 400, { fit: "cover" })
      .flatten({ background: "#14181c" })
      .jpeg({ quality: 85 })
      .toBuffer();
    data = new Uint8Array(output);
  } catch {
    return { error: t.actions.imageUnreadable };
  }

  await prisma.$transaction([
    prisma.avatar.upsert({
      where: { userId: user.id },
      create: { userId: user.id, data, mimeType: "image/jpeg" },
      update: { data, mimeType: "image/jpeg" },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { avatarUrl: `/api/avatar/${user.id}?v=${Date.now()}` },
    }),
  ]);

  refresh();
  return { success: t.actions.avatarSaved };
}

export async function deleteAvatar() {
  const user = await requireUser();
  await prisma.$transaction([
    prisma.avatar.deleteMany({ where: { userId: user.id } }),
    prisma.user.update({ where: { id: user.id }, data: { avatarUrl: null } }),
  ]);
  refresh();
}

export async function deleteAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const { passwordHash } = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { passwordHash: true },
  });
  if (!(await bcrypt.compare(String(formData.get("password") ?? ""), passwordHash))) {
    return { error: (await getActionI18n()).t.actions.wrongPassword };
  }

  // Alle zugehörigen Daten werden per ON DELETE CASCADE mitgelöscht
  await prisma.user.delete({ where: { id: user.id } });
  await deleteSession();
  redirect("/");
}
