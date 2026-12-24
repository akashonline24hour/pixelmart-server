import { clean, escapeRegex } from "../../utils/text.js";
import { idFilter } from "../../utils/ids.js";
import { pagedResponse, parsePaging } from "../../utils/paging.js";
import { listActiveCategories } from "../categories/categories.service.js";

export const EXPERIENCE_LEVELS = [
  "Just starting",
  "1 to 3 years",
  "More than 3 years",
];
const STATUSES = ["pending", "approved", "rejected"];
const PHONE_PATTERN = /^[+\d][\d\s\-()]{5,19}$/;

const users = (db) => db.collection("user");

function isHttps(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

// Returns { errors, data }. Use data only when errors is empty.
export async function validateApplication(db, body = {}) {
  const categories = (await listActiveCategories(db)).map((item) => item.name);

  const data = {
    storeName: clean(body.storeName),
    storeDescription: clean(body.storeDescription),
    category: clean(body.category),
    experience: clean(body.experience),
    portfolioUrl: clean(body.portfolioUrl),
    phone: clean(body.phone),
    acceptedTerms: body.acceptedTerms === true,
  };

  const errors = [];
  if (data.storeName.length < 3 || data.storeName.length > 60)
    errors.push("Store name must be 3 to 60 characters");
  if (data.storeDescription.length < 30 || data.storeDescription.length > 600)
    errors.push("Store description must be 30 to 600 characters");
  if (!categories.includes(data.category))
    errors.push("Choose the category you will sell in");
  if (!EXPERIENCE_LEVELS.includes(data.experience))
    errors.push("Choose your experience level");
  if (data.portfolioUrl && !isHttps(data.portfolioUrl))
    errors.push("The portfolio link must start with https://");
  if (!PHONE_PATTERN.test(data.phone))
    errors.push("Enter a valid contact number");
  if (!data.acceptedTerms)
    errors.push("You must accept the seller terms to apply");

  return { errors, data };
}

// Returns { application } or { error, status }
export async function submitApplication(db, buyer, data) {
  const application = {
    ...data,
    status: "pending",
    submittedAt: new Date(),
    reviewedAt: null,
    reviewedBy: "",
    reviewNote: "",
  };

  // Only a buyer without a pending application can apply
  const result = await users(db).updateOne(
    {
      email: buyer.email,
      role: "buyer",
      "sellerApplication.status": { $ne: "pending" },
    },
    { $set: { sellerApplication: application } },
  );
  if (result.modifiedCount === 1) return { application };

  const current = await users(db).findOne(
    { email: buyer.email },
    { projection: { "sellerApplication.status": 1 } },
  );
  if (current?.sellerApplication?.status === "pending") {
    return { error: "Your application is already pending review", status: 409 };
  }
  return { error: "Only buyers can apply to become a seller", status: 403 };
}

// ---------- admin ----------

export async function listApplications(db, query) {
  const { page, limit } = parsePaging(query, 10, 50);

  const filter = { sellerApplication: { $exists: true } };
  if (STATUSES.includes(query.status)) {
    filter["sellerApplication.status"] = query.status;
  }

  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { name: pattern },
      { email: pattern },
      { "sellerApplication.storeName": pattern },
    ];
  }

  const [rows, total] = await Promise.all([
    users(db)
      .find(filter, {
        projection: {
          name: 1,
          email: 1,
          image: 1,
          role: 1,
          createdAt: 1,
          sellerApplication: 1,
        },
      })
      .sort({ "sellerApplication.submittedAt": -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    users(db).countDocuments(filter),
  ]);

  const items = rows.map((row) => ({
    userId: String(row._id),
    name: row.name,
    email: row.email,
    image: row.image || "",
    role: row.role || "buyer",
    createdAt: row.createdAt,
    application: row.sellerApplication,
  }));

  return pagedResponse(items, total, page, limit);
}

// Approving changes the role and the status in one update
export async function reviewApplication(db, admin, userId, action, note) {
  const filter = idFilter(userId);
  if (!filter) return { error: "Invalid user", status: 400 };

  const user = await users(db).findOne(filter);
  if (!user?.sellerApplication) {
    return { error: "Application not found", status: 404 };
  }
  if (user.sellerApplication.status !== "pending") {
    return { error: "This application was already reviewed", status: 409 };
  }
  if (action === "approve" && user.role !== "buyer") {
    return { error: "Only a buyer can be approved as a seller", status: 409 };
  }

  const now = new Date();
  const changes = {
    "sellerApplication.status": action === "approve" ? "approved" : "rejected",
    "sellerApplication.reviewedAt": now,
    "sellerApplication.reviewedBy": admin.email,
    "sellerApplication.reviewNote": note,
  };
  if (action === "approve") changes.role = "seller";

  const result = await users(db).updateOne(
    { _id: user._id, "sellerApplication.status": "pending" },
    { $set: changes },
  );
  if (result.modifiedCount !== 1) {
    return { error: "This application was already reviewed", status: 409 };
  }

  return {
    application: {
      ...user.sellerApplication,
      status: changes["sellerApplication.status"],
      reviewedAt: now,
      reviewedBy: admin.email,
      reviewNote: note,
    },
  };
}
