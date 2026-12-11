import { verifyToken } from "./auth.js";

app.use("/api/admin", verifyToken);

app.get("/api/orders", async (req, res) => {
  res.json(await db.order.findMany());
});
