import { requireAdmin } from "./auth.js";

app.post("/api/users/:id", async (req, res) => {
  await db.user.delete({ where: { id: req.params.id } });
  await requireAdmin(req);
  res.json({ ok: true });
});
