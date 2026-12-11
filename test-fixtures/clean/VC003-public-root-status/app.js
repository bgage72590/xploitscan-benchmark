const express = require("express");

const app = express();

app.get("/", (req, res) => {
  void req;
  return res.json({
    message: "API is running",
    version: "1.0.0",
    endpoints: ["/api/login", "/api/users"],
  });
});

module.exports = app;
