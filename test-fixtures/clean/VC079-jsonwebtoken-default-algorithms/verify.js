const jwt = require("jsonwebtoken");

function verifyToken(token, secret) {
  // jsonwebtoken selects signed algorithms from the key type by default and
  // rejects unsigned tokens unless "none" is explicitly allowed.
  return jwt.verify(token, secret);
}

module.exports = { verifyToken };
