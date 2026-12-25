import { toObjectId } from "../../utils/ids.js";
import { escapeRegex } from "../../utils/text.js";
import { pagedResponse, parsePaging } from "../../utils/paging.js";
import { ORDER_STATUSES, toClientOrder } from "./orders.service.js";

const orders = (db) => db.collection("orders");

// Search by order ID or buyer email, filter by order status
export async function listAllOrders(db, query) {
  const { page, limit } = parsePaging(query, 10, 50);
  const filter = {};

  if (ORDER_STATUSES.includes(query.status)) filter.status = query.status;

  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ orderNumber: pattern }, { buyerEmail: pattern }];
  }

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

export async function getOrderDetails(db, id) {
  const _id = toObjectId(id);
  const order = _id && (await orders(db).findOne({ _id }));
  if (!order) return null;

  const payment = await db
    .collection("payments")
    .findOne(
      { orderId: order._id },
      { projection: { stripeSessionId: 0, buyerId: 0 } },
    );

  return { order: toClientOrder(order), payment };
}
