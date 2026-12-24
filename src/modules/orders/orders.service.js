import { randomBytes } from "node:crypto";
import { toObjectId } from "../../utils/ids.js";
import { fromCents, summarize, toCents } from "../../utils/money.js";
import { pagedResponse, parsePaging } from "../../utils/paging.js";
import { getStripe } from "../../services/stripe.js";
import { ownedProductIds } from "../cart/cart.service.js";

// The platform keeps 10% of every sale. The seller gets 90%.
export const COMMISSION_RATE = 0.1;
export const ORDER_STATUSES = ["pending", "completed", "cancelled", "failed"];
const MAX_ITEMS = 20;

const orders = (db) => db.collection("orders");

// Stripe sends buyers back to the client app (AUTH_URL is the client's address)
const clientUrl = () =>
  (process.env.AUTH_URL || "http://localhost:3000").replace(/\/+$/, "");

export function toClientOrder(order) {
  const { stripeSessionId: _stripeSessionId, ...safe } = order;
  return safe;
}

// A readable Order ID, for example PX-M3K9A1-4F2C
function newOrderNumber() {
  const time = Date.now().toString(36).toUpperCase();
  const random = randomBytes(2).toString("hex").toUpperCase();
  return `PX-${time}-${random}`;
}

// One line of an order. The price and the commission are fixed at purchase time.
function buildItem(product) {
  const finalCents = toCents(product.discountPrice ?? product.price);
  const commissionCents = Math.round(finalCents * COMMISSION_RATE);

  return {
    productId: String(product._id),
    name: product.name,
    thumbnail: product.thumbnail,
    category: product.category,
    fileType: product.fileType,
    fileSize: product.fileSize,
    sellerId: product.sellerId,
    sellerName: product.sellerName,
    price: product.price,
    discountPrice: product.discountPrice ?? null,
    finalPrice: fromCents(finalCents),
    commission: fromCents(commissionCents),
    sellerEarning: fromCents(finalCents - commissionCents),
    downloadCount: 0,
  };
}

async function refund(session) {
  try {
    const intent =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id;
    if (intent) await getStripe().refunds.create({ payment_intent: intent });
  } catch (err) {
    console.error("Refund failed:", err.message);
  }
}

// One payment record per Stripe session. Only non-sensitive details are kept.
async function recordPayment(db, order, session, status, now) {
  try {
    await db.collection("payments").insertOne({
      orderId: order._id,
      orderNumber: order.orderNumber,
      transactionId:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : (session.payment_intent?.id ?? null),
      stripeSessionId: session.id,
      gateway: "stripe",
      amount: order.total,
      currency: order.currency,
      status,
      buyerId: order.buyerId,
      buyerName: order.buyerName,
      buyerEmail: order.buyerEmail,
      validatedAt: now,
      validation: {
        sessionStatus: session.status,
        paymentStatus: session.payment_status,
        amountTotal: (session.amount_total ?? 0) / 100,
        livemode: Boolean(session.livemode),
        methods: session.payment_method_types ?? [],
      },
      createdAt: now,
    });
  } catch (err) {
    if (err.code !== 11000) throw err; // a duplicate means it was already recorded
  }
}

// Runs once, by whichever request marks the order as paid first
async function completeOrder(db, order, session, now) {
  await recordPayment(db, order, session, "paid", now);

  const productIds = order.items.map((item) => item.productId);
  await db
    .collection("products")
    .updateMany(
      { _id: { $in: productIds.map(toObjectId).filter(Boolean) } },
      { $inc: { totalSales: 1 } },
    );

  // The bought products leave the cart
  await db
    .collection("user")
    .updateOne(
      { email: order.buyerEmail },
      { $pull: { cart: { productId: { $in: productIds } } } },
    );
}

// Makes our order match what Stripe says about its session. Safe to call many times.
// Returns { status: "paid" | "pending" | "failed" | "cancelled", order }
export async function syncOrderWithSession(db, order, session) {
  const now = new Date();
  const fresh = () => orders(db).findOne({ _id: order._id });

  if (order.paymentStatus === "paid") return { status: "paid", order };
  if (order.paymentStatus === "refunded") return { status: "failed", order };

  if (session.payment_status === "paid") {
    const amountMatches = (session.amount_total ?? 0) === toCents(order.total);

    // Paid for an order that was cancelled, or the amount is wrong: give the money back
    if (order.status !== "pending" || !amountMatches) {
      await refund(session);
      await orders(db).updateOne(
        { _id: order._id },
        {
          $set: { status: "failed", paymentStatus: "refunded", updatedAt: now },
        },
      );
      return { status: "failed", order: await fresh() };
    }

    // Only one request can win this update, so the order is completed exactly once
    const claimed = await orders(db).updateOne(
      { _id: order._id, status: "pending" },
      {
        $set: {
          status: "completed",
          paymentStatus: "paid",
          paidAt: now,
          updatedAt: now,
        },
      },
    );
    if (claimed.modifiedCount === 1)
      await completeOrder(db, order, session, now);

    return { status: "paid", order: await fresh() };
  }

  if (session.status === "expired") {
    const failed = await orders(db).updateOne(
      { _id: order._id, status: "pending" },
      { $set: { status: "failed", paymentStatus: "failed", updatedAt: now } },
    );
    if (failed.modifiedCount === 1) {
      await recordPayment(db, order, session, "failed", now);
    }
    const latest = await fresh();
    return {
      status: latest.status === "cancelled" ? "cancelled" : "failed",
      order: latest,
    };
  }

  return {
    status: order.status === "cancelled" ? "cancelled" : "pending",
    order,
  };
}

// Stops a pending order. If it turns out to be paid already, the normal logic takes over.
async function cancelOrder(db, order) {
  if (order.stripeSessionId) {
    try {
      await getStripe().checkout.sessions.expire(order.stripeSessionId);
    } catch {
      try {
        const session = await getStripe().checkout.sessions.retrieve(
          order.stripeSessionId,
        );
        return await syncOrderWithSession(db, order, session);
      } catch (err) {
        console.error("Could not check the payment session:", err.message);
        return { status: "pending", order };
      }
    }
  }

  await orders(db).updateOne(
    { _id: order._id, status: "pending" },
    {
      $set: {
        status: "cancelled",
        paymentStatus: "unpaid",
        updatedAt: new Date(),
      },
    },
  );
  return { status: "cancelled", order };
}

// Starting a new checkout cancels the buyer's older unpaid attempts
async function cancelPendingOrders(db, buyerId) {
  const pending = await orders(db)
    .find({ buyerId, status: "pending" })
    .limit(5)
    .toArray();
  for (const order of pending) await cancelOrder(db, order);
}

// source "cart" buys the whole cart. source "buyNow" buys one product.
export async function startCheckout(db, buyer, { source, productId }) {
  let ids;
  if (source === "buyNow") {
    ids = [String(productId ?? "")];
  } else {
    const doc = await db
      .collection("user")
      .findOne({ email: buyer.email }, { projection: { cart: 1 } });
    ids = (doc?.cart ?? []).map((entry) => entry.productId);
  }

  ids = [...new Set(ids)].slice(0, MAX_ITEMS);
  const objectIds = ids.map(toObjectId).filter(Boolean);
  if (objectIds.length === 0) {
    return {
      error: source === "buyNow" ? "Product not found" : "Your cart is empty",
      status: 400,
    };
  }

  // The prices come from the database, never from the browser
  const [products, owned] = await Promise.all([
    db
      .collection("products")
      .find({ _id: { $in: objectIds }, status: "approved" })
      .toArray(),
    ownedProductIds(db, buyer.id),
  ]);

  const payable = products.filter((product) => !owned.has(String(product._id)));
  if (payable.length === 0) {
    return {
      error: products.length
        ? "You already own these products"
        : "These products are no longer available",
      status: 409,
    };
  }

  await cancelPendingOrders(db, buyer.id);

  const items = payable.map(buildItem);
  const totals = summarize(items);
  const now = new Date();

  const { insertedId } = await orders(db).insertOne({
    orderNumber: newOrderNumber(),
    buyerId: buyer.id,
    buyerName: buyer.name,
    buyerEmail: buyer.email,
    items,
    subtotal: totals.subtotal,
    discount: totals.discount,
    total: totals.total,
    currency: "usd",
    status: "pending",
    paymentStatus: "unpaid",
    stripeSessionId: null,
    createdAt: now,
    updatedAt: now,
  });

  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      customer_email: buyer.email,
      client_reference_id: String(insertedId),
      line_items: items.map((item) => ({
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: toCents(item.finalPrice),
          product_data: {
            name: item.name,
            ...(item.thumbnail.length <= 1500
              ? { images: [item.thumbnail] }
              : {}),
          },
        },
      })),
      metadata: { orderId: String(insertedId), buyerId: buyer.id },
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      success_url: `${clientUrl()}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl()}/payment/cancelled?order=${insertedId}`,
    });

    await orders(db).updateOne(
      { _id: insertedId },
      { $set: { stripeSessionId: session.id } },
    );
    return { url: session.url, orderId: String(insertedId) };
  } catch (err) {
    await orders(db).deleteOne({ _id: insertedId });
    throw err;
  }
}

// Called when Stripe sends the buyer back. Asks Stripe what really happened.
export async function confirmCheckout(db, buyer, sessionId) {
  const session = await getStripe().checkout.sessions.retrieve(sessionId);

  if (session.metadata?.buyerId !== buyer.id) {
    return { error: "This payment is not yours", status: 403 };
  }

  const order = await orders(db).findOne({ stripeSessionId: session.id });
  if (!order) return { error: "Order not found", status: 404 };

  return syncOrderWithSession(db, order, session);
}

export async function cancelCheckout(db, buyer, orderId) {
  const _id = toObjectId(orderId);
  const order = _id && (await orders(db).findOne({ _id, buyerId: buyer.id }));
  if (!order) return { error: "Order not found", status: 404 };

  if (order.status !== "pending") {
    return {
      status: order.status === "completed" ? "paid" : order.status,
      order,
    };
  }

  const result = await cancelOrder(db, order);
  return { status: result.status, order: await orders(db).findOne({ _id }) };
}

// ---------- the buyer's own orders ----------

export async function listMine(db, buyerId, query) {
  const { page, limit } = parsePaging(query, 10, 50);

  const filter = { buyerId };
  if (ORDER_STATUSES.includes(query.status)) filter.status = query.status;

  const [items, total] = await Promise.all([
    orders(db)
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    orders(db).countDocuments(filter),
  ]);

  return pagedResponse(items.map(toClientOrder), total, page, limit);
}

// One order with its transaction details. Buyers only ever see their own.
export async function getMine(db, buyerId, id) {
  const _id = toObjectId(id);
  if (!_id) return null;

  const order = await orders(db).findOne({ _id, buyerId });
  if (!order) return null;

  const payment = await db.collection("payments").findOne(
    { orderId: order._id },
    {
      projection: {
        _id: 0,
        transactionId: 1,
        gateway: 1,
        amount: 1,
        currency: 1,
        status: 1,
        validatedAt: 1,
      },
    },
  );

  return { order: toClientOrder(order), payment };
}
