import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyBuyer } from "../../middleware/verifyRole.js";
import { addItem, cartCount, removeItem, showCart } from "./cart.controller.js";

const router = Router();

// Only buyers have a cart
router.use(verifyToken, verifyBuyer);

router.get("/", showCart);
router.get("/count", cartCount);
router.post("/", addItem);
router.delete("/:productId", removeItem);

export default router;
