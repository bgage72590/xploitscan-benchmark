import { verifyToken } from "./auth.js";

app.use("/api/admin", verifyToken);

app.get("/api/admin-public", async (req, res) => {
  res.json(await db.report.findMany());
});

app.get("/api/administrators", async (req, res) => {
  res.json(await db.user.findMany());
});
