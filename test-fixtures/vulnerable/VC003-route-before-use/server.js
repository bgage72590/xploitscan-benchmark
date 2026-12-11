import { verifyToken } from "./auth.js";

app.get("/api/orders", async (req, res) => {
  res.json(await db.order.findMany());
});

app.use(verifyToken);
