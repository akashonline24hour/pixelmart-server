import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import { adminList, adminReview } from "./sellerApplications.controller.js";

const router = Router();

// Every route here is for admins only
router.use(verifyToken, verifyAdmin);

router.get("/", adminList);
router.patch("/:userId/review", adminReview);

export default router;
