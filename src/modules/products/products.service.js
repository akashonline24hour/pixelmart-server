import { toObjectId } from "../../utils/ids.js";
import { escapeRegex } from "../../utils/text.js";
import { pagedResponse, parsePaging } from "../../utils/paging.js";
import { getStoredFileSize, removeFile } from "../../services/storage.js";
import {
  MAX_FILE_BYTES,
  PRODUCT_STATUSES,
  fileTypeFromName,
} from "./products.constants.js";

const productsCollection = (db) => db.collection("products");

// Never send the private storage key to a browser
export function toClient(product) {
  const { fileKey: _fileKey, ...safe } = product;
  return safe;
}

// Checks that the uploaded file really exists and belongs to this seller.
// Returns { fileType, fileSize, fileName } or { error }.
export async function inspectUploadedFile(sellerId, fileKey) {
  if (!fileKey.startsWith(`${sellerId}/`) || fileKey.includes("..")) {
    return { error: "Invalid product file" };
  }

  const fileType = fileTypeFromName(fileKey);
  if (!fileType) return { error: "This file type is not allowed" };

  const size = await getStoredFileSize(fileKey);
  if (!size) return { error: "Upload the product file first" };
  if (size > MAX_FILE_BYTES) {
    await removeFile(fileKey);
    return { error: "The file is larger than 50 MB" };
  }

  const fileName = fileKey
    .slice(fileKey.indexOf("/") + 1)
    .replace(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}-/, "");

  return { fileType, fileSize: size, fileName };
}

export async function createProduct(db, seller, data, file) {
  const now = new Date();
  const product = {
    ...data,
    finalPrice: data.discountPrice ?? data.price,
    fileType: file.fileType,
    fileSize: file.fileSize,
    fileName: file.fileName,
    sellerId: seller.id,
    sellerName: seller.name,
    sellerImage: seller.image,
    status: "pending", // a seller can never approve their own product
    rejectionReason: "",
    ratingAverage: 0,
    ratingCount: 0,
    totalSales: 0,
    createdAt: now,
    updatedAt: now,
  };

  const result = await productsCollection(db).insertOne(product);
  return { ...product, _id: result.insertedId };
}

// ---------- seller ----------

export async function listMine(db, sellerId, query) {
  const { page, limit } = parsePaging(query);

  const filter = { sellerId };
  if (PRODUCT_STATUSES.includes(query.status)) filter.status = query.status;
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  if (search) filter.name = new RegExp(escapeRegex(search), "i");

  const [items, total] = await Promise.all([
    productsCollection(db)
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    productsCollection(db).countDocuments(filter),
  ]);

  return pagedResponse(items.map(toClient), total, page, limit);
}

// Ownership is part of the query, so another seller's product is simply "not found"
export async function getOwnedProduct(db, sellerId, id) {
  const _id = toObjectId(id);
  if (!_id) return null;
  return productsCollection(db).findOne({ _id, sellerId });
}

const IMPORTANT_FIELDS = [
  "name",
  "category",
  "shortDescription",
  "description",
  "thumbnail",
  "previewImages",
  "price",
  "tags",
  "fileKey",
];

export async function updateProduct(db, existing, data, file) {
  const importantChanged = IMPORTANT_FIELDS.some(
    (field) => JSON.stringify(existing[field]) !== JSON.stringify(data[field]),
  );

  const changes = {
    ...data,
    ...(file ?? {}),
    finalPrice: data.discountPrice ?? data.price,
    updatedAt: new Date(),
  };

  // A rejected product is resubmitted. An approved one is re-checked
  // when something important changed.
  const resubmit =
    existing.status === "rejected" ||
    (existing.status === "approved" && importantChanged);
  if (resubmit) {
    changes.status = "pending";
    changes.rejectionReason = "";
  }

  await productsCollection(db).updateOne(
    { _id: existing._id },
    { $set: changes },
  );

  if (data.fileKey !== existing.fileKey) await removeFile(existing.fileKey);

  return { resubmitted: resubmit, status: changes.status ?? existing.status };
}

// No sales: delete it and its file. Has sales: archive it, so buyers keep their downloads.
export async function removeOrArchive(db, product) {
  if (product.totalSales > 0) {
    await productsCollection(db).updateOne(
      { _id: product._id },
      { $set: { status: "archived", updatedAt: new Date() } },
    );
    return "archived";
  }

  await productsCollection(db).deleteOne({ _id: product._id });
  await removeFile(product.fileKey);
  return "deleted";
}

// ---------- admin ----------

export async function listAll(db, query) {
  const { page, limit } = parsePaging(query);

  const filter = {};
  if (PRODUCT_STATUSES.includes(query.status)) filter.status = query.status;
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: pattern }, { sellerName: pattern }];
  }

  const [items, total] = await Promise.all([
    productsCollection(db)
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    productsCollection(db).countDocuments(filter),
  ]);

  return pagedResponse(items.map(toClient), total, page, limit);
}

export async function findProduct(db, id) {
  const _id = toObjectId(id);
  if (!_id) return null;
  return productsCollection(db).findOne({ _id });
}

export async function setStatus(db, product, status, reason, adminEmail) {
  const now = new Date();
  const changes = {
    status,
    rejectionReason: status === "rejected" ? reason : "",
    reviewedBy: adminEmail,
    reviewedAt: now,
    updatedAt: now,
  };
  if (status === "approved") changes.approvedAt = now;

  await productsCollection(db).updateOne(
    { _id: product._id },
    { $set: changes },
  );
  return changes;
}

export async function deleteProduct(db, product) {
  await productsCollection(db).deleteOne({ _id: product._id });
  await removeFile(product.fileKey);
}
