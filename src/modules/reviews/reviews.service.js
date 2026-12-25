import { toObjectId } from "../../utils/ids.js";
import { clean, escapeRegex } from "../../utils/text.js";
import { pagedResponse, parsePaging } from "../../utils/paging.js";

const reviews = (db) => db.collection("reviews");

// What a visitor may see about a review. Buyer and seller ids stay private.
const PUBLIC_PROJECTION = {
  buyerId: 0,
  sellerId: 0,
  productName: 0,
  status: 0,
  removalReason: 0,
  removedBy: 0,
  removedAt: 0,
};

// What the owner of a review (or a seller or admin) may see. The ids stay private.
const OWNER_PROJECTION = { buyerId: 0, sellerId: 0 };

// A buyer may review a product only after a verified, paid order that contains it
export async function hasPurchased(db, buyerId, productId) {
  const order = await db
    .collection("orders")
    .findOne(
      { buyerId, paymentStatus: "paid", "items.productId": productId },
      { projection: { _id: 1 } },
    );
  return Boolean(order);
}

// Recalculates the product's average and count from its active reviews
export async function refreshProductRating(db, productId) {
  const _id = toObjectId(productId);
  if (!_id) return;

  const [stats] = await reviews(db)
    .aggregate([
      { $match: { productId, status: "active" } },
      {
        $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } },
      },
    ])
    .toArray();

  await db.collection("products").updateOne(
    { _id },
    {
      $set: {
        ratingAverage: stats ? Math.round(stats.average * 10) / 10 : 0,
        ratingCount: stats?.count ?? 0,
      },
    },
  );
}

function validateReview(body) {
  const rating = Number(body?.rating);
  const comment = clean(body?.comment);

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: "Choose a rating from 1 to 5" };
  }
  if (comment.length < 10 || comment.length > 1000) {
    return { error: "Write a comment of 10 to 1000 characters" };
  }
  return { rating, comment };
}

// Returns { review } or { error, status }
export async function createReview(db, buyer, body) {
  const productId = clean(body?.productId);
  const _id = toObjectId(productId);
  if (!_id) return { error: "Invalid product", status: 400 };

  const checked = validateReview(body);
  if (checked.error) return { error: checked.error, status: 400 };

  const product = await db.collection("products").findOne({ _id });
  if (!product) return { error: "Product not found", status: 404 };

  if (product.sellerId === buyer.id) {
    return { error: "You cannot review your own product", status: 403 };
  }
  if (!(await hasPurchased(db, buyer.id, productId))) {
    return {
      error: "Only buyers who purchased this product can review it",
      status: 403,
    };
  }

  const now = new Date();
  const review = {
    productId,
    productName: product.name,
    sellerId: product.sellerId,
    buyerId: buyer.id,
    buyerName: buyer.name,
    buyerImage: buyer.image,
    rating: checked.rating,
    comment: checked.comment,
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  try {
    const result = await reviews(db).insertOne(review);
    review._id = result.insertedId;
  } catch (err) {
    // The unique index allows one review per buyer and product
    if (err.code === 11000) {
      return { error: "You have already reviewed this product", status: 409 };
    }
    throw err;
  }

  await refreshProductRating(db, productId);
  return { review };
}

async function findOwn(db, buyerId, id) {
  const _id = toObjectId(id);
  if (!_id) return null;
  return reviews(db).findOne({ _id, buyerId });
}

export async function updateReview(db, buyer, id, body) {
  const review = await findOwn(db, buyer.id, id);
  if (!review) return { error: "Review not found", status: 404 };
  if (review.status !== "active") {
    return {
      error: "This review was removed and cannot be edited",
      status: 409,
    };
  }

  const checked = validateReview(body);
  if (checked.error) return { error: checked.error, status: 400 };

  await reviews(db).updateOne(
    { _id: review._id },
    {
      $set: {
        rating: checked.rating,
        comment: checked.comment,
        updatedAt: new Date(),
      },
    },
  );
  await refreshProductRating(db, review.productId);
  return { ok: true };
}

export async function deleteReview(db, buyer, id) {
  const review = await findOwn(db, buyer.id, id);
  if (!review) return { error: "Review not found", status: 404 };

  await reviews(db).deleteOne({ _id: review._id });
  await refreshProductRating(db, review.productId);
  return { ok: true };
}

// ---------- public ----------

// The newest reviews of approved products, for the home page
export function latestReviews(db) {
  return reviews(db)
    .aggregate([
      { $match: { status: "active" } },
      { $sort: { createdAt: -1 } },
      { $limit: 30 },
      { $addFields: { productObjectId: { $toObjectId: "$productId" } } },
      {
        $lookup: {
          from: "products",
          localField: "productObjectId",
          foreignField: "_id",
          as: "product",
        },
      },
      { $unwind: "$product" },
      { $match: { "product.status": "approved" } },
      { $limit: 6 },
      {
        $project: {
          _id: 1,
          productId: 1,
          productName: 1,
          reviewerName: "$buyerName",
          reviewerImage: "$buyerImage",
          rating: 1,
          comment: 1,
          createdAt: 1,
        },
      },
    ])
    .toArray();
}

export async function listForProduct(db, productId, query) {
  const { page, limit } = parsePaging(query, 5, 20);
  const filter = { productId, status: "active" };

  const [items, total, rows] = await Promise.all([
    reviews(db)
      .find(filter, { projection: PUBLIC_PROJECTION })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    reviews(db).countDocuments(filter),
    reviews(db)
      .aggregate([
        { $match: filter },
        { $group: { _id: "$rating", count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of rows) distribution[row._id] = row.count;

  return { ...pagedResponse(items, total, page, limit), distribution };
}

// ---------- buyer ----------

export async function getMyReviewState(db, buyer, productId) {
  const purchased = await hasPurchased(db, buyer.id, productId);
  const review = await reviews(db).findOne(
    { productId, buyerId: buyer.id },
    { projection: OWNER_PROJECTION },
  );
  return { purchased, review };
}

export async function listMine(db, buyerId, query) {
  const { page, limit } = parsePaging(query, 10, 50);
  const filter = { buyerId };

  const [items, total] = await Promise.all([
    reviews(db)
      .find(filter, { projection: OWNER_PROJECTION })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    reviews(db).countDocuments(filter),
  ]);
  return pagedResponse(items, total, page, limit);
}

// ---------- seller ----------

// Reviews of the seller's own products, filtered by product and rating
export async function listForSeller(db, sellerId, query) {
  const { page, limit } = parsePaging(query, 10, 50);
  const filter = { sellerId, status: "active" };

  if (typeof query.productId === "string" && toObjectId(query.productId)) {
    filter.productId = query.productId;
  }
  const rating = Number(query.rating);
  if (Number.isInteger(rating) && rating >= 1 && rating <= 5)
    filter.rating = rating;

  const [items, total] = await Promise.all([
    reviews(db)
      .find(filter, { projection: OWNER_PROJECTION })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    reviews(db).countDocuments(filter),
  ]);
  return pagedResponse(items, total, page, limit);
}

// ---------- admin ----------

export async function listAll(db, query) {
  const { page, limit } = parsePaging(query, 10, 50);
  const filter = {};

  if (["active", "removed"].includes(query.status))
    filter.status = query.status;
  const rating = Number(query.rating);
  if (Number.isInteger(rating) && rating >= 1 && rating <= 5)
    filter.rating = rating;

  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ buyerName: pattern }, { productName: pattern }];
  }

  const [items, total] = await Promise.all([
    reviews(db)
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    reviews(db).countDocuments(filter),
  ]);
  return pagedResponse(items, total, page, limit);
}

export async function removeReview(db, id, reason, adminEmail) {
  const _id = toObjectId(id);
  const review = _id && (await reviews(db).findOne({ _id }));
  if (!review) return { error: "Review not found", status: 404 };
  if (review.status === "removed") {
    return { error: "This review was already removed", status: 409 };
  }

  const text = clean(reason);
  if (text.length < 5 || text.length > 300) {
    return {
      error: "Give a moderation reason of 5 to 300 characters",
      status: 400,
    };
  }

  const now = new Date();
  await reviews(db).updateOne(
    { _id },
    {
      $set: {
        status: "removed",
        removalReason: text,
        removedBy: adminEmail,
        removedAt: now,
        updatedAt: now,
      },
    },
  );
  await refreshProductRating(db, review.productId);
  return { ok: true };
}

// Products this buyer paid for and has not reviewed yet
export async function listPendingReviews(db, buyerId) {
  const purchased = await db
    .collection("orders")
    .aggregate([
      { $match: { buyerId, paymentStatus: "paid" } },
      { $unwind: "$items" },
      { $sort: { paidAt: -1 } },
      {
        $group: {
          _id: "$items.productId",
          name: { $first: "$items.name" },
          thumbnail: { $first: "$items.thumbnail" },
          purchasedAt: { $first: "$paidAt" },
        },
      },
      { $sort: { purchasedAt: -1 } },
    ])
    .toArray();

  const reviewed = new Set(
    (
      await reviews(db).find({ buyerId }).project({ productId: 1 }).toArray()
    ).map((review) => review.productId),
  );

  return purchased
    .filter((product) => !reviewed.has(product._id))
    .map((product) => ({
      productId: product._id,
      name: product.name,
      thumbnail: product.thumbnail,
      purchasedAt: product.purchasedAt,
    }));
}
