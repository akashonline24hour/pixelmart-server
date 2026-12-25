import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import { getOrderDetails, listAllOrders } from "./orders.admin.service.js";

const router = Router();

// Read only. There is deliberately no route that marks an order as paid:
// only Stripe's verified payment can do that.
router.use(verifyToken, verifyAdmin);

router.get("/", async (req, res) => {
  res.json(await listAllOrders(req.app.locals.db, req.query));
});

router.get("/:id", async (req, res) => {
  const result = await getOrderDetails(req.app.locals.db, req.params.id);
  if (!result) return res.status(404).json({ message: "Order not found" });
  res.json(result);
});

export default router;
