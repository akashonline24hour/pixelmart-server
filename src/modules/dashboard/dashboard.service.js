import { fillMonths, lastMonths, round2 } from "../../utils/months.js";

// Everything on the buyer's overview, calculated by MongoDB from the buyer's own orders
export async function buyerOverview(db, buyer) {
  const months = lastMonths(6);

  const [facets] = await db
    .collection("orders")
    .aggregate([
      { $match: { buyerId: buyer.id, paymentStatus: "paid" } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                purchases: { $sum: 1 },
                spent: { $sum: "$total" },
              },
            },
          ],
          products: [
            { $unwind: "$items" },
            { $group: { _id: "$items.productId" } },
            { $count: "count" },
          ],
          recent: [
            { $sort: { paidAt: -1 } },
            { $limit: 5 },
            {
              $project: {
                orderNumber: 1,
                paidAt: 1,
                total: 1,
                itemCount: { $size: "$items" },
                firstItem: { $arrayElemAt: ["$items.name", 0] },
              },
            },
          ],
          downloads: [
            { $unwind: "$items" },
            { $match: { "items.lastDownloadedAt": { $exists: true } } },
            { $sort: { "items.lastDownloadedAt": -1 } },
            { $limit: 5 },
            {
              $project: {
                _id: 0,
                productId: "$items.productId",
                name: "$items.name",
                thumbnail: "$items.thumbnail",
                fileType: "$items.fileType",
                lastDownloadedAt: "$items.lastDownloadedAt",
              },
            },
          ],
          monthly: [
            { $match: { paidAt: { $gte: months[0].start } } },
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
                spent: { $sum: "$total" },
                orders: { $sum: 1 },
              },
            },
          ],
        },
      },
    ])
    .toArray();

  const totalReviews = await db
    .collection("reviews")
    .countDocuments({ buyerId: buyer.id, status: "active" });

  const totals = facets.totals[0];

  return {
    stats: {
      totalPurchases: totals?.purchases ?? 0,
      totalSpent: round2(totals?.spent),
      downloadableProducts: facets.products[0]?.count ?? 0,
      totalReviews,
    },
    recentPurchases: facets.recent,
    recentDownloads: facets.downloads,
    monthlySpending: fillMonths(months, facets.monthly, {
      spent: 0,
      orders: 0,
    }).map((point) => ({ ...point, spent: round2(point.spent) })),
  };
}
