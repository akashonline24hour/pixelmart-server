import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyBuyer, verifySeller } from "../../middleware/verifyRole.js";
import {
  buyerStats,
  sellerEarningsStats,
  sellerSalesList,
  sellerStats,
} from "./dashboard.controller.js";

const router = Router();

// The admin overview is added in the next part
router.get("/buyer", verifyToken, verifyBuyer, buyerStats);

router.get("/seller", verifyToken, verifySeller, sellerStats);
router.get("/seller/sales", verifyToken, verifySeller, sellerSalesList);
router.get("/seller/earnings", verifyToken, verifySeller, sellerEarningsStats);

export default router;
