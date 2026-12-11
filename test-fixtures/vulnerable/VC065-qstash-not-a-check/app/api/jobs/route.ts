import { verifyQstashSignature } from "@/lib/qstash";

export async function POST(req: Request) {
  await db.job.create({ data: { id: "j" } });
  return new Response("ok");
}

export async function PUT(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("upstash-signature");
  await db.job.create({ data: { id: "j" } });
  verifyQstashSignature(rawBody, sig, process.env.QSTASH_CURRENT_SIGNING_KEY);
  return new Response("ok");
}

export async function PATCH(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("upstash-signature");
  try {
    verifyQstashSignature(rawBody, sig, process.env.QSTASH_CURRENT_SIGNING_KEY);
  } catch (err) {
    console.log(err);
  }
  await db.job.create({ data: { id: "j" } });
  return new Response("ok");
}

export async function DELETE(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("upstash-signature");
  verifyQstashSignature(rawBody, sig, "");
  await db.job.create({ data: { id: "j" } });
  return new Response("ok");
}
