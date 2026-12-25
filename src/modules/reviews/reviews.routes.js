import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyBuyer, verifySeller } from "../../middleware/verifyRole.js";
import {
  create,
  latest,
  myReviews,
  myState,
  pendingReviews,
  productReviews,
  remove,
  sellerReviews,
  update,
} from "./reviews.controller.js";

const router = Router();

// Public
router.get("/latest", latest);
router.get("/product/:productId", productReviews);

// Buyer
router.get("/mine", verifyToken, verifyBuyer, myReviews);
router.get("/pending", verifyToken, verifyBuyer, pendingReviews);
router.get("/mine/:productId", verifyToken, verifyBuyer, myState);
router.post("/", verifyToken, verifyBuyer, create);
router.put("/:id", verifyToken, verifyBuyer, update);
router.delete("/:id", verifyToken, verifyBuyer, remove);

// Seller: read only
router.get("/seller", verifyToken, verifySeller, sellerReviews);

export default router;
