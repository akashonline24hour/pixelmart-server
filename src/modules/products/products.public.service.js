import { toObjectId } from "../../utils/ids.js";
import { escapeRegex } from "../../utils/text.js";
import { pagedResponse, parsePaging } from "../../utils/paging.js";
import { EXTENSION_TO_TYPE } from "./products.constants.js";

const products = (db) => db.collection("products");

// Public responses never include private or admin-only fields
const PUBLIC_PROJECTION = {
  fileKey: 0,
  reviewedBy: 0,
  reviewedAt: 0,
  rejectionReason: 0,
};

const FILE_TYPES = new Set(Object.values(EXTENSION_TO_TYPE));

// What a visitor's search words are matched against
const SEARCH_FIELDS = [
  "name",
  "shortDescription",
  "description",
  "tags",
  "sellerName",
  "category",
  "fileType",
];

const SORTS = {
  newest: { createdAt: -1 },
  "price-low": { finalPrice: 1, createdAt: -1 },
  "price-high": { finalPrice: -1, createdAt: -1 },
  "best-selling": { totalSales: -1, ratingAverage: -1, createdAt: -1 },
};

// "25" becomes 25. Blank or invalid text becomes undefined.
function toNumber(value) {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

// Search, filters and sorting all come from the URL, and they work together
export function buildExploreFilter(query, extraConditions = []) {
  const conditions = [{ status: "approved" }, ...extraConditions];

  // Every word must match somewhere, so "ui kit figma" finds a Figma UI kit
  const search =
    typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  if (search) {
    for (const word of search.split(/\s+/).slice(0, 6)) {
      const pattern = new RegExp(escapeRegex(word), "i");
      conditions.push({
        $or: SEARCH_FIELDS.map((field) => ({ [field]: pattern })),
      });
    }
  }

  if (typeof query.category === "string" && query.category) {
    conditions.push({ category: query.category });
  }

  const fileType =
    typeof query.fileType === "string" ? query.fileType.toUpperCase() : "";
  if (FILE_TYPES.has(fileType)) conditions.push({ fileType });

  const min = toNumber(query.minPrice);
  const max = toNumber(query.maxPrice);
  if (min !== undefined) conditions.push({ finalPrice: { $gte: min } });
  if (max !== undefined) conditions.push({ finalPrice: { $lte: max } });

  const rating = toNumber(query.rating);
  if (rating !== undefined && rating >= 1 && rating <= 5) {
    conditions.push({ ratingAverage: { $gte: rating } });
  }

  return { $and: conditions };
}

export async function exploreProducts(db, query, extraConditions = []) {
  const { page, limit } = parsePaging(query, 12, 24);
  const filter = buildExploreFilter(query, extraConditions);
  const sort =
    typeof query.sort === "string" && Object.hasOwn(SORTS, query.sort)
      ? SORTS[query.sort]
      : SORTS.newest;

  const [items, total] = await Promise.all([
    products(db)
      .find(filter, { projection: PUBLIC_PROJECTION })
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    products(db).countDocuments(filter),
  ]);

  return pagedResponse(items, total, page, limit);
}

const topProducts = (db, sort, limit) =>
  products(db)
    .find({ status: "approved" }, { projection: PUBLIC_PROJECTION })
    .sort(sort)
    .limit(limit)
    .toArray();

export const getFeatured = (db) =>
  topProducts(db, { ratingAverage: -1, totalSales: -1, createdAt: -1 }, 6);

// Popularity is measured by the number of sales
export const getTrending = (db) =>
  topProducts(db, { totalSales: -1, ratingAverage: -1, createdAt: -1 }, 8);

export const getRecent = (db) => topProducts(db, { createdAt: -1 }, 4);

export async function getPublicProduct(db, id) {
  const _id = toObjectId(id);
  if (!_id) return null;
  return products(db).findOne(
    { _id, status: "approved" },
    { projection: PUBLIC_PROJECTION },
  );
}
