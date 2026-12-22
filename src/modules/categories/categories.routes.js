import { Router } from "express";
import { getCategories } from "./categories.controller.js";

const router = Router();

// Public: the product form and the Explore filters use it
router.get("/", getCategories);

export default router;
