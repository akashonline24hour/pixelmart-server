import { pagedResponse, parsePaging } from "../../utils/paging.js";
import { escapeRegex } from "../../utils/text.js";
import { fillMonths, lastMonths, round2 } from "../../utils/months.js";

const orders = (db) => db.collection("orders");
const monthOf = { $dateToString: { format: "%Y-%m", date: "$paidAt" } };

// ---------- buyer ----------

// Everything on the buyer's overview, calculated by MongoDB from the buyer's own orders
export async function buyerOverview(db, buyer) {
  const months = lastMonths(6);

  const [facets] = await orders(db)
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
                _id: monthOf,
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

// ---------- seller ----------

// One row per sold item that belongs to this seller. Only paid (verified) orders count,
// and the second $match keeps just this seller's items inside an order.
const sellerItems = (sellerId, extra = []) => [
  { $match: { paymentStatus: "paid", "items.sellerId": sellerId } },
  { $unwind: "$items" },
  { $match: { "items.sellerId": sellerId } },
  ...extra,
];

export async function sellerOverview(db, seller) {
  const months = lastMonths(6);

  const [productRows, ratingRows, orderFacets] = await Promise.all([
    db
      .collection("products")
      .aggregate([
        { $match: { sellerId: seller.id } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ])
      .toArray(),
    db
      .collection("products")
      .aggregate([
        { $match: { sellerId: seller.id, ratingCount: { $gt: 0 } } },
        {
          $group: {
            _id: null,
            weighted: {
              $sum: { $multiply: ["$ratingAverage", "$ratingCount"] },
            },
            count: { $sum: "$ratingCount" },
          },
        },
      ])
      .toArray(),
    orders(db)
      .aggregate([
        ...sellerItems(seller.id),
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  sales: { $sum: 1 },
                  gross: { $sum: "$items.finalPrice" },
                  net: { $sum: "$items.sellerEarning" },
                },
              },
            ],
            monthly: [
              { $match: { paidAt: { $gte: months[0].start } } },
              {
                $group: {
                  _id: monthOf,
                  sales: { $sum: 1 },
                  earnings: { $sum: "$items.sellerEarning" },
                },
              },
            ],
            best: [
              {
                $group: {
                  _id: "$items.productId",
                  name: { $first: "$items.name" },
                  thumbnail: { $first: "$items.thumbnail" },
                  sales: { $sum: 1 },
                  earnings: { $sum: "$items.sellerEarning" },
                },
              },
              { $sort: { sales: -1, earnings: -1 } },
              { $limit: 5 },
              {
                $project: {
                  _id: 0,
                  productId: "$_id",
                  name: 1,
                  thumbnail: 1,
                  sales: 1,
                  earnings: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
  ]);

  const counts = Object.fromEntries(
    productRows.map((row) => [row._id, row.count]),
  );
  const totalProducts = productRows.reduce((sum, row) => sum + row.count, 0);
  const ratings = ratingRows[0];
  const facets = orderFacets[0];
  const totals = facets.totals[0];

  return {
    stats: {
      totalProducts,
      approved: counts.approved ?? 0,
      pending: counts.pending ?? 0,
      rejected: counts.rejected ?? 0,
      archived: counts.archived ?? 0,
      totalSales: totals?.sales ?? 0,
      grossSales: round2(totals?.gross),
      estimatedEarnings: round2(totals?.net),
      averageRating: ratings
        ? Math.round((ratings.weighted / ratings.count) * 10) / 10
        : 0,
      reviewCount: ratings?.count ?? 0,
    },
    monthly: fillMonths(months, facets.monthly, { sales: 0, earnings: 0 }).map(
      (point) => ({ ...point, earnings: round2(point.earnings) }),
    ),
    bestSellers: facets.best.map((item) => ({
      ...item,
      earnings: round2(item.earnings),
    })),
  };
}

// The sales table: one row per sold product, newest first
export async function sellerSales(db, seller, query) {
  const { page, limit } = parsePaging(query, 10, 50);

  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const extra = [];
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    extra.push({
      $match: { $or: [{ "items.name": pattern }, { orderNumber: pattern }] },
    });
  }

  const [facets] = await orders(db)
    .aggregate([
      ...sellerItems(seller.id, extra),
      {
        $facet: {
          items: [
            { $sort: { paidAt: -1 } },
            { $skip: (page - 1) * limit },
            { $limit: limit },
            {
              $project: {
                _id: 0,
                orderId: "$_id",
                orderNumber: 1,
                paidAt: 1,
                productId: "$items.productId",
                productName: "$items.name",
                quantity: { $literal: 1 },
                gross: "$items.finalPrice",
                commission: "$items.commission",
                net: "$items.sellerEarning",
              },
            },
          ],
          total: [{ $count: "count" }],
        },
      },
    ])
    .toArray();

  return pagedResponse(facets.items, facets.total[0]?.count ?? 0, page, limit);
}

// Totals and a month-by-month history, from verified paid orders only
export async function sellerEarnings(db, seller) {
  const months = lastMonths(12);

  const [facets] = await orders(db)
    .aggregate([
      ...sellerItems(seller.id),
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                sales: { $sum: 1 },
                gross: { $sum: "$items.finalPrice" },
                commission: { $sum: "$items.commission" },
                net: { $sum: "$items.sellerEarning" },
              },
            },
          ],
          monthly: [
            { $match: { paidAt: { $gte: months[0].start } } },
            {
              $group: {
                _id: monthOf,
                sales: { $sum: 1 },
                gross: { $sum: "$items.finalPrice" },
                commission: { $sum: "$items.commission" },
                net: { $sum: "$items.sellerEarning" },
              },
            },
          ],
        },
      },
    ])
    .toArray();

  const totals = facets.totals[0];

  return {
    totals: {
      sales: totals?.sales ?? 0,
      gross: round2(totals?.gross),
      commission: round2(totals?.commission),
      net: round2(totals?.net),
    },
    history: fillMonths(months, facets.monthly, {
      sales: 0,
      gross: 0,
      commission: 0,
      net: 0,
    }).map((point) => ({
      ...point,
      gross: round2(point.gross),
      commission: round2(point.commission),
      net: round2(point.net),
    })),
  };
}

// ---------- admin ----------

export async function adminOverview(db) {
  const months = lastMonths(6);
  const signupMonth = {
    $dateToString: { format: "%Y-%m", date: "$createdAt" },
  };

  const [
    roleRows,
    productRows,
    orderFacets,
    signupRows,
    categoryRows,
    pendingSellers,
  ] = await Promise.all([
    db
      .collection("user")
      .aggregate([
        {
          $group: { _id: { $ifNull: ["$role", "buyer"] }, count: { $sum: 1 } },
        },
      ])
      .toArray(),
    db
      .collection("products")
      .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
      .toArray(),
    orders(db)
      .aggregate([
        {
          $facet: {
            all: [{ $count: "count" }],
            paid: [
              { $match: { paymentStatus: "paid" } },
              {
                $group: {
                  _id: null,
                  orders: { $sum: 1 },
                  revenue: { $sum: "$total" },
                },
              },
            ],
            commission: [
              { $match: { paymentStatus: "paid" } },
              { $unwind: "$items" },
              {
                $group: {
                  _id: null,
                  commission: { $sum: "$items.commission" },
                },
              },
            ],
            monthly: [
              {
                $match: {
                  paymentStatus: "paid",
                  paidAt: { $gte: months[0].start },
                },
              },
              {
                $group: {
                  _id: monthOf,
                  orders: { $sum: 1 },
                  revenue: { $sum: "$total" },
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    db
      .collection("user")
      .aggregate([
        { $match: { createdAt: { $gte: months[0].start } } },
        { $group: { _id: signupMonth, users: { $sum: 1 } } },
      ])
      .toArray(),
    db
      .collection("products")
      .aggregate([
        { $match: { status: "approved" } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $project: { _id: 0, category: "$_id", count: 1 } },
      ])
      .toArray(),
    db
      .collection("user")
      .countDocuments({ "sellerApplication.status": "pending" }),
  ]);

  const roles = Object.fromEntries(roleRows.map((row) => [row._id, row.count]));
  const products = Object.fromEntries(
    productRows.map((row) => [row._id, row.count]),
  );
  const facets = orderFacets[0];
  const paid = facets.paid[0];

  return {
    stats: {
      totalUsers: roleRows.reduce((sum, row) => sum + row.count, 0),
      sellers: roles.seller ?? 0,
      buyers: roles.buyer ?? 0,
      admins: roles.admin ?? 0,
      totalProducts: productRows.reduce((sum, row) => sum + row.count, 0),
      pendingProducts: products.pending ?? 0,
      pendingSellerApplications: pendingSellers,
      totalOrders: facets.all[0]?.count ?? 0,
      paidOrders: paid?.orders ?? 0,
      grossRevenue: round2(paid?.revenue),
      platformEarnings: round2(facets.commission[0]?.commission),
    },
    monthly: fillMonths(months, facets.monthly, { orders: 0, revenue: 0 }).map(
      (point) => ({ ...point, revenue: round2(point.revenue) }),
    ),
    registrations: fillMonths(months, signupRows, { users: 0 }),
    categories: categoryRows,
  };
}
