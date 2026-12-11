const path = require("path");
const fs = require("fs");

app.get("/file", (req, res) => {
  const fromUpload = path.join("/uploads", req.file.originalname);
  const fromHeader = path.join("/uploads", req.headers["x-file"]);
  const fromCookie = path.join("/uploads", req.cookies.file);
  fs.readFile(fromUpload, (err, data) => res.send(data));
});
