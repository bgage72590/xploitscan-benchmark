function verifyAdmin(req, res, next) { next(); }

router.use(verifyAdmin);

router.delete("/api/users/:id", async (req, res) => {
  await db.user.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});
