import { verifyToken, verifyAdmin } from "./auth.js";

app.use("/api/admin", verifyToken, verifyAdmin);

app.get("/api/admin/users", async (req, res) => {
  res.json(await db.user.findMany());
});
