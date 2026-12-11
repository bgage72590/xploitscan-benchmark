function parseQueue(rawBody: string, sig: string | null) {
  return verifyQstashSignature(rawBody, sig, process.env.QSTASH_CURRENT_SIGNING_KEY);
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("upstash-signature");
  parseQueue(rawBody, sig);
  await db.job.create({ data: { id: "j" } });
  return new Response("ok");
}
