import { toObjectId } from "../../utils/ids.js";
import { exploreProducts } from "../products/products.public.service.js";

// Sellers with approved products, with their live profile from the user collection
export function listFeaturedSellers(db, limit = 4) {
  return db
    .collection("products")
    .aggregate([
      { $match: { status: "approved" } },
      {
        $group: {
          _id: "$sellerId",
          productCount: { $sum: 1 },
          totalSales: { $sum: "$totalSales" },
        },
      },
      {
        $lookup: {
          from: "user",
          let: { sellerId: "$_id" },
          pipeline: [
            {
              $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$sellerId"] } },
            },
            { $project: { name: 1, image: 1, bio: 1, role: 1, status: 1 } },
          ],
          as: "seller",
        },
      },
      { $unwind: "$seller" },
      {
        $match: {
          "seller.role": "seller",
          "seller.status": { $ne: "blocked" },
        },
      },
      { $sort: { productCount: -1, totalSales: -1 } },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          id: "$_id",
          name: "$seller.name",
          image: "$seller.image",
          bio: "$seller.bio",
          productCount: 1,
          totalSales: 1,
        },
      },
    ])
    .toArray();
}

export async function getSellerProfile(db, id) {
  const objectId = toObjectId(id);
  if (!objectId) return null;

  const user = await db
    .collection("user")
    .findOne({ $or: [{ _id: objectId }, { _id: id }] });
  if (!user || user.role !== "seller" || user.status === "blocked") return null;

  const [stats] = await db
    .collection("products")
    .aggregate([
      { $match: { sellerId: String(user._id), status: "approved" } },
      {
        $group: {
          _id: null,
          productCount: { $sum: 1 },
          totalSales: { $sum: "$totalSales" },
        },
      },
    ])
    .toArray();

  return {
    id: String(user._id),
    name: user.name,
    image: user.image || "",
    bio: user.bio || "",
    memberSince: user.createdAt,
    productCount: stats?.productCount ?? 0,
    totalSales: stats?.totalSales ?? 0,
  };
}

export function listSellerProducts(db, sellerId, query) {
  return exploreProducts(db, query, [{ sellerId }]);
}
