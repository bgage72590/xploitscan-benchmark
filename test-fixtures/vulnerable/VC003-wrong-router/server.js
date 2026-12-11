import { verifyToken } from "./auth.js";

const admin = express.Router();
const pub = express.Router();

admin.use(verifyToken);

pub.get("/api/orders", async (req, res) => {
  res.json(await db.order.findMany());
});
