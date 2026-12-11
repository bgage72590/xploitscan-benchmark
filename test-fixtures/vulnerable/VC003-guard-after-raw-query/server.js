import { requireAdmin } from "./auth.js";

app.post("/api/reports", async (req, res) => {
  await db.query("DELETE FROM reports WHERE id = $1", [req.body.id]);
  await requireAdmin(req);
  res.json({ ok: true });
});
