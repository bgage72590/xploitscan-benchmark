import { constructEvent } from "@/lib/stripe";

export async function POST(req: Request) {
  await db.processedEvents.create({ data: { id: "evt" } });
  return new Response("ok");
}

export async function PUT(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");
  await db.processedEvents.create({ data: { id: "evt" } });
  constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  return new Response("ok");
}

export async function PATCH(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");
  try {
    constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.log(err);
  }
  await db.processedEvents.create({ data: { id: "evt" } });
  return new Response("ok");
}

export async function DELETE(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");
  constructEvent(body, sig, "");
  await db.processedEvents.create({ data: { id: "evt" } });
  return new Response("ok");
}
