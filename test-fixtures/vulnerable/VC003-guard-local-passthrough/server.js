function requireAdmin() {}

app.post("/api/users/:id", requireAdmin, async (req, res) => {
  await db.user.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});
