import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import {
  adminDeleteProduct,
  adminGetProduct,
  adminListProducts,
  adminSetStatus,
} from "./products.controller.js";

const router = Router();

// Every route here is for admins only
router.use(verifyToken, verifyAdmin);

router.get("/", adminListProducts);
router.get("/:id", adminGetProduct);
router.patch("/:id/status", adminSetStatus);
router.delete("/:id", adminDeleteProduct);

export default router;
