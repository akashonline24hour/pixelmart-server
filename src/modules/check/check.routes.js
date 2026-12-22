import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import {
  verifyAdmin,
  verifyBuyer,
  verifySeller,
} from "../../middleware/verifyRole.js";

// Temporary test routes. We delete this module after the real modules exist.
const router = Router();

const reply = (req, res) =>
  res.json({ ok: true, role: req.user.role, email: req.user.email });

router.get("/any", verifyToken, reply);
router.get("/buyer", verifyToken, verifyBuyer, reply);
router.get("/seller", verifyToken, verifySeller, reply);
router.get("/admin", verifyToken, verifyAdmin, reply);

export default router;