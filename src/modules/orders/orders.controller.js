import {
  cancelCheckout,
  confirmCheckout,
  getMine,
  listMine,
  startCheckout,
  toClientOrder,
} from "./orders.service.js";

export async function checkout(req, res) {
  const result = await startCheckout(req.app.locals.db, req.user, {
    source: req.body?.source === "buyNow" ? "buyNow" : "cart",
    productId: req.body?.productId,
  });
  if (result.error)
    return res.status(result.status).json({ message: result.error });

  res.json({ url: result.url, orderId: result.orderId });
}

export async function confirm(req, res) {
  const sessionId = String(req.body?.sessionId ?? "");
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
    return res.status(400).json({ message: "Invalid payment session" });
  }

  let result;
  try {
    result = await confirmCheckout(req.app.locals.db, req.user, sessionId);
  } catch (err) {
    if (err.type === "StripeInvalidRequestError") {
      return res.status(404).json({ message: "Payment session not found" });
    }
    throw err;
  }

  if (result.error)
    return res.status(result.status).json({ message: result.error });
  res.json({ status: result.status, order: toClientOrder(result.order) });
}

export async function cancel(req, res) {
  const result = await cancelCheckout(
    req.app.locals.db,
    req.user,
    req.params.id,
  );
  if (result.error)
    return res.status(result.status).json({ message: result.error });
  res.json({ status: result.status, order: toClientOrder(result.order) });
}

export async function myOrders(req, res) {
  res.json(await listMine(req.app.locals.db, req.user.id, req.query));
}

export async function myOrder(req, res) {
  const result = await getMine(req.app.locals.db, req.user.id, req.params.id);
  if (!result) return res.status(404).json({ message: "Order not found" });
  res.json(result);
}
