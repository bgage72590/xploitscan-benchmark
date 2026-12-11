import { requireAdmin } from "./auth.js";

app.post("/api/users/:id", async (req, res) => {
  if (req.body.force) {
    await requireAdmin(req);
  }
  await db.user.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

app.delete("/api/accounts/:id", async (req, res) => {
  const allowed = await requireAdmin(req);
  await db.account.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});
