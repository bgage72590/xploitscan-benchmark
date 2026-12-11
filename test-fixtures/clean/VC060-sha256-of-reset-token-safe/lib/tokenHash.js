const crypto = require("crypto");

// The password: token is stored only as a hash.
function hashResetToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

module.exports = { hashResetToken };
