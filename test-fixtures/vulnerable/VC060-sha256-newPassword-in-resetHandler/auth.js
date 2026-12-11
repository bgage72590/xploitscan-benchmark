const { createHash } = require("crypto");

function resetHandler(newPassword) {
  return createHash("sha256").update(newPassword).digest("hex");
}

function savePassphrase(passphrase) {
  return createHash("sha256").update(passphrase).digest("hex");
}

function change(currentPassword) {
  return createHash("sha256").update(currentPassword).digest("hex");
}

function setFromUser(user) {
  return createHash("sha256").update(user.password).digest("hex");
}

function setUpper(NEWPASSWORD) {
  return createHash("sha256").update(NEWPASSWORD).digest("hex");
}
