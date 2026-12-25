import { Router } from "express";
import healthRoutes from "../modules/health/health.routes.js";
import usersRoutes from "../modules/users/users.routes.js";
import categoriesRoutes from "../modules/categories/categories.routes.js";
import productsRoutes from "../modules/products/products.routes.js";
import adminProductsRoutes from "../modules/products/products.admin.routes.js";
import sellersRoutes from "../modules/sellers/sellers.routes.js";
import cartRoutes from "../modules/cart/cart.routes.js";
import ordersRoutes from "../modules/orders/orders.routes.js";
import downloadsRoutes from "../modules/downloads/downloads.routes.js";
import checkRoutes from "../modules/check/check.routes.js";
import reviewsRoutes from "../modules/reviews/reviews.routes.js";
import adminReviewsRoutes from "../modules/reviews/reviews.admin.routes.js";
import sellerApplicationsRoutes from "../modules/sellerApplications/sellerApplications.routes.js";
import adminSellerApplicationsRoutes from "../modules/sellerApplications/sellerApplications.admin.routes.js";
import dashboardRoutes from "../modules/dashboard/dashboard.routes.js";
import adminUsersRoutes from "../modules/users/users.admin.routes.js";
import adminOrdersRoutes from "../modules/orders/orders.admin.routes.js";
import adminPaymentsRoutes from "../modules/payments/payments.admin.routes.js";

const router = Router();

// Each feature lives in src/modules/<name>. Add its router here.
router.use("/health", healthRoutes);
router.use("/users", usersRoutes);
router.use("/categories", categoriesRoutes);
router.use("/products", productsRoutes);
router.use("/admin/products", adminProductsRoutes);
router.use("/sellers", sellersRoutes);
router.use("/cart", cartRoutes);
router.use("/orders", ordersRoutes);
router.use("/downloads", downloadsRoutes);
router.use("/check", checkRoutes); // temporary, removed later
router.use("/reviews", reviewsRoutes);
router.use("/admin/reviews", adminReviewsRoutes);
router.use("/seller-applications", sellerApplicationsRoutes);
router.use("/admin/sellers", adminSellerApplicationsRoutes);
router.use("/dashboard", dashboardRoutes);

// Admin routes for users, orders, and payments
router.use("/admin/users", adminUsersRoutes);
router.use("/admin/orders", adminOrdersRoutes);
router.use("/admin/payments", adminPaymentsRoutes);

export default router;
