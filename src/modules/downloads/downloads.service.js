import { toObjectId } from "../../utils/ids.js";
import { createDownloadUrl } from "../../services/storage.js";

// Every product this buyer has paid for, newest purchase first
export function listDownloads(db, buyerId) {
  return db
    .collection("orders")
    .aggregate([
      { $match: { buyerId, paymentStatus: "paid" } },
      { $unwind: "$items" },
      { $sort: { paidAt: -1 } },
      {
        $group: {
          _id: "$items.productId",
          orderId: { $first: "$_id" },
          orderNumber: { $first: "$orderNumber" },
          name: { $first: "$items.name" },
          thumbnail: { $first: "$items.thumbnail" },
          category: { $first: "$items.category" },
          fileType: { $first: "$items.fileType" },
          fileSize: { $first: "$items.fileSize" },
          sellerName: { $first: "$items.sellerName" },
          purchasedAt: { $first: "$paidAt" },
          downloadCount: { $sum: { $ifNull: ["$items.downloadCount", 0] } },
          lastDownloadedAt: { $max: "$items.lastDownloadedAt" },
        },
      },
      { $sort: { purchasedAt: -1 } },
      {
        $project: {
          _id: 0,
          productId: "$_id",
          orderId: 1,
          orderNumber: 1,
          name: 1,
          thumbnail: 1,
          category: 1,
          fileType: 1,
          fileSize: 1,
          sellerName: 1,
          purchasedAt: 1,
          downloadCount: 1,
          lastDownloadedAt: 1,
        },
      },
    ])
    .toArray();
}

// A 60-second link, only for a buyer who paid for this product
export async function createDownloadLink(db, buyer, productId) {
  const _id = toObjectId(productId);
  if (!_id) return { error: "Product not found", status: 404 };

  const order = await db
    .collection("orders")
    .findOne(
      {
        buyerId: buyer.id,
        paymentStatus: "paid",
        "items.productId": productId,
      },
      { projection: { _id: 1 } },
    );
  if (!order) {
    return { error: "Buy this product to download it", status: 403 };
  }

  // The product stays downloadable even if the seller archived it
  const product = await db.collection("products").findOne({ _id });
  if (!product)
    return { error: "This file is no longer available", status: 404 };

  const url = await createDownloadUrl(product.fileKey, 60, product.fileName);

  await db.collection("orders").updateOne(
    { _id: order._id, "items.productId": productId },
    {
      $set: { "items.$.lastDownloadedAt": new Date() },
      $inc: { "items.$.downloadCount": 1 },
    },
  );

  return { url, fileName: product.fileName };
}
