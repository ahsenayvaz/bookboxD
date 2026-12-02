"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/db";

export type FollowResult = { error?: string };

const UNKNOWN_USER = "Diesen Leser gibt es nicht (mehr).";

// Benutzernamen werden klein geschrieben gespeichert (siehe usernameSchema)
async function findUser(username: unknown) {
  if (typeof username !== "string" || username.trim() === "") return null;
  return prisma.user.findUnique({
    where: { username: username.trim().toLowerCase() },
    select: { id: true },
  });
}

// ID-16: Einem anderen Leser folgen (einseitig, ohne Freundschaftsanfrage). Mehrfaches Folgen ist folgenlos.
export async function followUser(username: string): Promise<FollowResult> {
  const user = await requireUser();
  const target = await findUser(username);
  if (!target) return { error: UNKNOWN_USER };
  if (target.id === user.id) return { error: "Du kannst dir nicht selbst folgen." };

  // skipDuplicates: idempotent, auch bei gleichzeitigen Klicks kein Fehler wegen doppelter Verbindung
  await prisma.follow.createMany({
    data: [{ followerId: user.id, followingId: target.id }],
    skipDuplicates: true,
  });

  refresh();
  return {};
}

// ID-16: Einem Leser nicht mehr folgen – ebenfalls idempotent
export async function unfollowUser(username: string): Promise<FollowResult> {
  const user = await requireUser();
  const target = await findUser(username);
  if (!target) return { error: UNKNOWN_USER };

  await prisma.follow.deleteMany({ where: { followerId: user.id, followingId: target.id } });

  refresh();
  return {};
}
