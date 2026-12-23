import { Router } from "express";
import {
  featuredSellers,
  sellerProducts,
  sellerProfile,
} from "./sellers.controller.js";

const router = Router();

// All public
router.get("/featured", featuredSellers);
router.get("/:id", sellerProfile);
router.get("/:id/products", sellerProducts);

export default router;
