import { getDb } from "../../config/db.js";
import { getStripe } from "../../services/stripe.js";
import { syncOrderWithSession } from "./orders.service.js";

export async function stripeWebhook(req, res) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return res.status(503).json({ message: "Webhook is not configured" });
  }

  let event;
  try {
    event = getStripe().webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      secret,
    );
  } catch (err) {
    return res.status(400).send(`Webhook error: ${err.message}`);
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.expired"
  ) {
    try {
      const db = await getDb();
      const session = event.data.object;
      const order = await db
        .collection("orders")
        .findOne({ stripeSessionId: session.id });
      if (order) await syncOrderWithSession(db, order, session);
    } catch (err) {
      console.error("Webhook handling failed:", err.message);
      return res.status(500).json({ received: false });
    }
  }

  res.json({ received: true });
}
