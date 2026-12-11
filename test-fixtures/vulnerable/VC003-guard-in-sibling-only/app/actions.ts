"use server";

import { requireAdmin } from "@/lib/auth";

export async function promoteUser(userId: string) {
  await requireAdmin();
  await db.user.update({ where: { id: userId }, data: { role: "admin" } });
}

export async function deleteUser(userId: string) {
  await db.user.delete({ where: { id: userId } });
}
