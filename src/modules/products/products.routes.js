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
import {
  explore,
  featured,
  productDetails,
  recent,
  trending,
} from "./products.public.controller.js";

const router = Router();

// Public catalog
router.get("/", explore);
router.get("/featured", featured);
router.get("/trending", trending);
router.get("/recent", recent);

// Seller routes
router.post("/upload-url", verifyToken, verifySeller, requestUploadUrl);
router.get("/mine", verifyToken, verifySeller, getMyProducts);
router.get("/mine/:id", verifyToken, verifySeller, getMyProduct);
router.post("/", verifyToken, verifySeller, createProductHandler);
router.put("/:id", verifyToken, verifySeller, updateProductHandler);
router.delete("/:id", verifyToken, verifySeller, deleteProductHandler);

// One approved product (public). This stays last, so it never catches the paths above.
router.get("/:id", productDetails);

export default router;
