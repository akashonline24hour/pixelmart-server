import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import { details, list, setRole, setStatus } from "./users.admin.controller.js";

const router = Router();

// Every route here is for admins only
router.use(verifyToken, verifyAdmin);

router.get("/", list);
router.get("/:id", details);
router.patch("/:id/role", setRole);
router.patch("/:id/status", setStatus);

export default router;
