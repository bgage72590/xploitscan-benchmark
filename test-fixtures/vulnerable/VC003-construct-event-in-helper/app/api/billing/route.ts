function parseStripe(body: string, sig: string | null) {
  return constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET);
}

export async function POST(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");
  parseStripe(body, sig);
  await db.event.create({ data: { id: "x" } });
  return new Response("ok");
}

export async function PUT(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");
  constructEvent(body, sig, undefined);
  await db.event.create({ data: { id: "x" } });
  return new Response("ok");
}
