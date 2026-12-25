import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyBuyer } from "../../middleware/verifyRole.js";
import { buyerStats } from "./dashboard.controller.js";

const router = Router();

// The seller and admin overviews are added in the next parts
router.get("/buyer", verifyToken, verifyBuyer, buyerStats);

export default router;
