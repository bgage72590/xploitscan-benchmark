import { requireAdmin } from "@/lib/auth";

export async function POST(req: Request) {
  await supabase.from("posts").insert({ title: req.body.title });
  await requireAdmin(req);
  return Response.json({ ok: true });
}
