export async function POST(req: Request) {
  await db.backup.deleteMany();
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("no", { status: 401 });
  }
  return new Response("ok");
}
