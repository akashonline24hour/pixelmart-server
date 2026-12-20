import { Router } from "express";
import healthRoutes from "../modules/health/health.routes.js";

const router = Router();

// Each feature lives in src/modules/<name>. Add its router here.
router.use("/health", healthRoutes);

export default router;