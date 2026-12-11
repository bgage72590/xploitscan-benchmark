export async function POST(req: Request) {
  await api.post("/login");
  await db.user.delete({ where: { id: "user" } });
  return Response.json({ ok: true });
}
