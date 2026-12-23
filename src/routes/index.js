import { Router } from "express";
import healthRoutes from "../modules/health/health.routes.js";
import usersRoutes from "../modules/users/users.routes.js";
import categoriesRoutes from "../modules/categories/categories.routes.js";
import productsRoutes from "../modules/products/products.routes.js";
import adminProductsRoutes from "../modules/products/products.admin.routes.js";
import checkRoutes from "../modules/check/check.routes.js";
import sellersRoutes from "../modules/sellers/sellers.routes.js";

const router = Router();

// Each feature lives in src/modules/<name>. Add its router here.
router.use("/health", healthRoutes);
router.use("/users", usersRoutes);
router.use("/sellers", sellersRoutes);
router.use("/categories", categoriesRoutes);
router.use("/products", productsRoutes);
router.use("/admin/products", adminProductsRoutes);
router.use("/check", checkRoutes); // temporary, removed later

export default router;
