import { requireAdmin } from "../auth.js";

router.get("/admin/users", async (req, res) => {
  await requireAdmin(req);
  res.json(await db.user.findMany());
});

router.delete("/admin/users/:id", async (req, res) => {
  await db.user.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});
