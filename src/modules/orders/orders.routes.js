import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyBuyer } from "../../middleware/verifyRole.js";
import {
  cancel,
  checkout,
  confirm,
  myOrder,
  myOrders,
} from "./orders.controller.js";

const router = Router();

// Buyer routes. Seller and admin order views are added with the dashboards.
router.post("/checkout", verifyToken, verifyBuyer, checkout);
router.post("/confirm", verifyToken, verifyBuyer, confirm);
router.get("/mine", verifyToken, verifyBuyer, myOrders);
router.get("/mine/:id", verifyToken, verifyBuyer, myOrder);
router.post("/:id/cancel", verifyToken, verifyBuyer, cancel);

export default router;
