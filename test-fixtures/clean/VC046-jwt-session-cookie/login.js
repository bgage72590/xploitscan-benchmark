const jwt = require("jsonwebtoken");

async function login(req, res) {
  const user = await authenticate(req.body.username, req.body.password);
  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET);
  res.cookie("session_token", token, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
  });
  return res.json({ ok: true });
}

module.exports = { login };
