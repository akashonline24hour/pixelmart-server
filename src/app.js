import express from "express";
import cors from "cors";
import { getDb } from "./config/db.js";
import apiRoutes from "./routes/index.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";
import { stripeWebhook } from "./modules/orders/orders.webhook.js";

const app = express();
app.set("trust proxy", 1);

// Allowed websites, for example: http://localhost:3000,https://your-site.vercel.app
const allowedOrigins = (process.env.CLIENT_URLS || "http://localhost:3000")
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

// Stripe checks its signature against the raw body, so this comes before express.json()
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhook,
);

app.use(express.json());

// Root check (does not need the database)
app.get("/", (req, res) => {
  res.json({ message: "PixelMart API is running" });
});

// Make the database available to every route below
app.use(async (req, res, next) => {
  try {
    req.app.locals.db = await getDb();
    next();
  } catch (err) {
    console.error("Database connection failed:", err.message);
    res.status(503).json({ message: "Database unavailable" });
  }
});

app.use("/api", apiRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
