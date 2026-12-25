import { idFilter } from "../../utils/ids.js";
import { escapeRegex } from "../../utils/text.js";
import { pagedResponse, parsePaging } from "../../utils/paging.js";
import { round2 } from "../../utils/months.js";
import { USER_ROLES, isLastActiveAdmin } from "./users.service.js";

const users = (db) => db.collection("user");

function toRow(user) {
  return {
    id: String(user._id),
    name: user.name || "",
    email: user.email,
    image: user.image || "",
    role: USER_ROLES.includes(user.role) ? user.role : "buyer",
    status: user.status === "blocked" ? "blocked" : "active",
    createdAt: user.createdAt,
    applicationStatus: user.sellerApplication?.status ?? null,
  };
}

export async function listUsers(db, query) {
  const { page, limit } = parsePaging(query, 10, 50);
  const filter = {};

  // A missing role counts as buyer, and a missing status counts as active
  if (query.role === "buyer") filter.role = { $in: ["buyer", null] };
  else if (USER_ROLES.includes(query.role)) filter.role = query.role;

  if (query.status === "blocked") filter.status = "blocked";
  else if (query.status === "active") filter.status = { $ne: "blocked" };

  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const [rows, total] = await Promise.all([
    users(db)
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    users(db).countDocuments(filter),
  ]);

  return pagedResponse(rows.map(toRow), total, page, limit);
}

export async function getUserDetails(db, id) {
  const filter = idFilter(id);
  const user = filter && (await users(db).findOne(filter));
  if (!user) return null;

  const userId = String(user._id);

  const [bought, sold, productCount] = await Promise.all([
    db
      .collection("orders")
      .aggregate([
        { $match: { buyerId: userId, paymentStatus: "paid" } },
        {
          $group: { _id: null, orders: { $sum: 1 }, spent: { $sum: "$total" } },
        },
      ])
      .toArray(),
    db
      .collection("orders")
      .aggregate([
        { $match: { paymentStatus: "paid", "items.sellerId": userId } },
        { $unwind: "$items" },
        { $match: { "items.sellerId": userId } },
        {
          $group: {
            _id: null,
            sales: { $sum: 1 },
            earnings: { $sum: "$items.sellerEarning" },
          },
        },
      ])
      .toArray(),
    db.collection("products").countDocuments({ sellerId: userId }),
  ]);

  return {
    user: {
      ...toRow(user),
      phone: user.phone || "",
      bio: user.bio || "",
      application: user.sellerApplication ?? null,
    },
    stats: {
      orders: bought[0]?.orders ?? 0,
      spent: round2(bought[0]?.spent),
      products: productCount,
      sales: sold[0]?.sales ?? 0,
      earnings: round2(sold[0]?.earnings),
    },
  };
}

// Returns { user } or { error, status }
export async function changeRole(db, id, role) {
  if (!USER_ROLES.includes(role)) {
    return { error: "Choose buyer, seller or admin", status: 400 };
  }

  const filter = idFilter(id);
  const user = filter && (await users(db).findOne(filter));
  if (!user) return { error: "User not found", status: 404 };

  if (user.role === role) return { user: toRow(user) };

  // The platform must always keep one active administrator
  if (role !== "admin" && (await isLastActiveAdmin(db, user))) {
    return {
      error: "This is the only active admin. Create another admin first.",
      status: 409,
    };
  }

  await users(db).updateOne(filter, { $set: { role, updatedAt: new Date() } });
  return { user: toRow({ ...user, role }) };
}

export async function changeStatus(db, admin, id, status) {
  if (!["active", "blocked"].includes(status)) {
    return { error: "Choose active or blocked", status: 400 };
  }

  const filter = idFilter(id);
  const user = filter && (await users(db).findOne(filter));
  if (!user) return { error: "User not found", status: 404 };

  if (status === "blocked") {
    if (String(user._id) === admin.id) {
      return { error: "You cannot block your own account", status: 409 };
    }
    if (await isLastActiveAdmin(db, user)) {
      return {
        error: "This is the only active admin and cannot be blocked",
        status: 409,
      };
    }
  }

  await users(db).updateOne(filter, {
    $set: { status, updatedAt: new Date() },
  });
  return { user: toRow({ ...user, status }) };
}
