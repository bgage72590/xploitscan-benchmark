function rejectInvalidCredentials(res) {
  return res.status(401).json({ error: "Invalid credentials" });
}

function rejectMissingToken(res) {
  return res.status(401).json({ error: "No token provided" });
}

function rejectInvalidToken(res) {
  return res.status(401).json({ error: "Invalid token" });
}

module.exports = {
  rejectInvalidCredentials,
  rejectMissingToken,
  rejectInvalidToken,
};
