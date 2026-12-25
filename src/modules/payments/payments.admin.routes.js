import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import { escapeRegex } from "../../utils/text.js";
import { pagedResponse, parsePaging } from "../../utils/paging.js";

const router = Router();

router.use(verifyToken, verifyAdmin);

// Search by transaction ID (or order ID), filter by payment status.
// The saved records hold no card data, so nothing sensitive can be shown.
router.get("/", async (req, res) => {
  const payments = req.app.locals.db.collection("payments");
  const { page, limit } = parsePaging(req.query, 10, 50);

  const filter = {};
  if (["paid", "failed"].includes(req.query.status))
    filter.status = req.query.status;

  const search =
    typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ transactionId: pattern }, { orderNumber: pattern }];
  }

  const [items, total] = await Promise.all([
    payments
      .find(filter, { projection: { stripeSessionId: 0, buyerId: 0 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    payments.countDocuments(filter),
  ]);

  res.json(pagedResponse(items, total, page, limit));
});

export default router;
