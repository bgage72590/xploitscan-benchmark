const path = require("path");
const fs = require("fs");

app.get("/avatar", (req, res) => {
  const report = path.join("/reports", String(req.user.id));
  fs.readFile(req.file.path, (err, data) => res.send(data));
  res.send(report);
});
