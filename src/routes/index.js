import { Router } from "express";
import healthRoutes from "../modules/health/health.routes.js";
import usersRoutes from "../modules/users/users.routes.js";
import categoriesRoutes from "../modules/categories/categories.routes.js";
import checkRoutes from "../modules/check/check.routes.js";

const router = Router();

// Each feature lives in src/modules/<name>. Add its router here.
router.use("/health", healthRoutes);
router.use("/users", usersRoutes);
router.use("/categories", categoriesRoutes);
router.use("/check", checkRoutes); // temporary, removed later

export default router;
