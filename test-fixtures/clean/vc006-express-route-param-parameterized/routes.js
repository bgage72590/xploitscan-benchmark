const express = require("express");
const db = require("./db");

const app = express();

app.get("/api/users/:id", requireAuth, async (req, res) => {
  const user = await db.query("SELECT * FROM users WHERE id = ? AND user_id = ?", [req.params.id, req.user.id]);
  res.json(user);
});

app.get("/api/orders/:orderId", requireAuth, async (req, res) => {
  const order = await db.query("SELECT * FROM orders WHERE id = $1 AND user_id = $2", [req.params.orderId, req.user.id]);
  res.json(order);
});
