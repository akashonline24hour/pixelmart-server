import { buyerOverview } from "./dashboard.service.js";

export async function buyerStats(req, res) {
  res.json(await buyerOverview(req.app.locals.db, req.user));
}
