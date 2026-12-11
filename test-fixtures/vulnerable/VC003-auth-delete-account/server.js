app.delete("/api/auth/delete-account", async (req, res) => {
  await db.user.delete({ where: { id: req.body.id } });
  res.json({ ok: true });
});

app.post("/users/:id/reset-password", async (req, res) => {
  const user = await db.user.findUnique({ where: { id: req.params.id } });
  await user.save();
  res.json({ ok: true });
});

app.post("/admin/reset-db", async (req, res) => {
  await db.session.deleteMany();
  res.json({ ok: true });
});

app.post("/api/loginas", async (req, res) => {
  await db.session.create({ data: { userId: req.body.userId } });
  res.json({ ok: true });
});
