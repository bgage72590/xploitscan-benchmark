export async function POST(req: Request) {
  const body = await req.json();
  await db.post.create({ data: body });
  return Response.json({ ok: true });
}
