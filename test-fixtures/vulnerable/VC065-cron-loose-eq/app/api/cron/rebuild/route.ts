export async function POST(req: Request) {
  if (req.headers.get("authorization") == `Bearer ${process.env.CRON_SECRET}`) {
    await db.backup.create({ data: { ok: true } });
    return new Response("ok");
  }
  return new Response("no", { status: 401 });
}
