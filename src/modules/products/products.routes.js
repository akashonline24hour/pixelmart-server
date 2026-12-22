import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifySeller } from "../../middleware/verifyRole.js";
import {
  createProductHandler,
  deleteProductHandler,
  getMyProduct,
  getMyProducts,
  requestUploadUrl,
  updateProductHandler,
} from "./products.controller.js";

const router = Router();

// Seller routes. The public catalog routes are added in a later step.
router.post("/upload-url", verifyToken, verifySeller, requestUploadUrl);
router.get("/mine", verifyToken, verifySeller, getMyProducts);
router.get("/mine/:id", verifyToken, verifySeller, getMyProduct);
router.post("/", verifyToken, verifySeller, createProductHandler);
router.put("/:id", verifyToken, verifySeller, updateProductHandler);
router.delete("/:id", verifyToken, verifySeller, deleteProductHandler);

export default router;
