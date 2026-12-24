import { toObjectId } from "../../utils/ids.js";
import { summarize } from "../../utils/money.js";

const MAX_CART_ITEMS = 50;
const users = (db) => db.collection("user");

// The ids of every product this buyer has already paid for
export async function ownedProductIds(db, buyerId) {
  const paid = await db
    .collection("orders")
    .find({ buyerId, paymentStatus: "paid" })
    .project({ "items.productId": 1 })
    .toArray();
  return new Set(
    paid.flatMap((order) => order.items.map((item) => item.productId)),
  );
}

function toCartItem(product) {
  return {
    productId: String(product._id),
    name: product.name,
    thumbnail: product.thumbnail,
    category: product.category,
    sellerName: product.sellerName,
    fileType: product.fileType,
    price: product.price,
    discountPrice: product.discountPrice ?? null,
    finalPrice: product.discountPrice ?? product.price,
  };
}

export async function getCart(db, user) {
  const doc = await users(db).findOne(
    { email: user.email },
    { projection: { cart: 1 } },
  );
  const ids = (doc?.cart ?? []).map((entry) => entry.productId);
  const objectIds = ids.map(toObjectId).filter(Boolean);

  const [products, owned] = await Promise.all([
    objectIds.length
      ? db
          .collection("products")
          .find({ _id: { $in: objectIds }, status: "approved" })
          .toArray()
      : [],
    ownedProductIds(db, user.id),
  ]);

  const byId = new Map(
    products.map((product) => [String(product._id), product]),
  );

  // Keep the cart order. Skip products that are gone, not approved, or already owned.
  const items = ids
    .map((id) => byId.get(id))
    .filter((product) => product && !owned.has(String(product._id)))
    .map(toCartItem);

  return { items, ...summarize(items) };
}

export async function getCartCount(db, user) {
  const doc = await users(db).findOne(
    { email: user.email },
    { projection: { cart: 1 } },
  );
  return doc?.cart?.length ?? 0;
}

// Returns { added } or { error, status }
export async function addToCart(db, user, productId) {
  const _id = toObjectId(productId);
  if (!_id) return { error: "Invalid product", status: 400 };

  const product = await db
    .collection("products")
    .findOne({ _id, status: "approved" }, { projection: { _id: 1 } });
  if (!product) return { error: "Product not found", status: 404 };

  const owned = await ownedProductIds(db, user.id);
  if (owned.has(productId)) {
    return { error: "You already own this product", status: 409 };
  }

  const result = await users(db).updateOne(
    {
      email: user.email,
      "cart.productId": { $ne: productId },
      [`cart.${MAX_CART_ITEMS - 1}`]: { $exists: false },
    },
    { $push: { cart: { productId, addedAt: new Date() } } },
  );
  if (result.modifiedCount === 1) return { added: true };

  // Nothing changed: it is already in the cart, or the cart is full
  const already = await users(db).findOne(
    { email: user.email, "cart.productId": productId },
    { projection: { _id: 1 } },
  );
  if (already) return { added: false };
  return { error: "Your cart is full", status: 409 };
}

export function removeFromCart(db, user, productId) {
  return users(db).updateOne(
    { email: user.email },
    { $pull: { cart: { productId } } },
  );
}
