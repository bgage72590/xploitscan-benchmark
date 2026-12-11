const { createHash } = require("crypto");

function save(user) {
  return createHash("sha256")
    .update(userPassword)
    .digest("hex");
}
