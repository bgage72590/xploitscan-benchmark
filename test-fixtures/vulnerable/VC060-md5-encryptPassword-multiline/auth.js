const crypto = require("node:crypto");

function encryptPassword(plain) {
  function format(label) {
    return label;
  }
  return crypto
    .createHash("md5")
    .update(plain)
    .digest("hex");
}
