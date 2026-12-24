import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyBuyer } from "../../middleware/verifyRole.js";
import { myApplication, submit } from "./sellerApplications.controller.js";

const router = Router();

// Any logged-in user can look at their own application status
router.get("/mine", verifyToken, myApplication);

// Only buyers can apply
router.post("/", verifyToken, verifyBuyer, submit);

export default router;
