import { Router } from "express";
import { rateLimit } from "../../middleware/rateLimit.js";
import { recommendProducts } from "./ai.controller.js";

const router = Router();

// Anyone can ask, but not too often, to protect the free API quota
const limiter = rateLimit({
  windowMs: 60_000,
  max: 8,
  message: "You are asking too quickly. Please wait a minute and try again.",
});

router.post("/recommend", limiter, recommendProducts);

export default router;
