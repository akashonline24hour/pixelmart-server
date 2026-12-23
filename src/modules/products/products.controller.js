import { clean } from "../../utils/text.js";
import { listActiveCategories } from "../categories/categories.service.js";
import {
  buildFileKey,
  bucketName,
  createUploadTarget,
} from "../../services/storage.js";
import {
  EXTENSION_TO_TYPE,
  MAX_FILE_BYTES,
  PRODUCT_STATUSES,
  fileTypeFromName,
} from "./products.constants.js";
import { validateProduct } from "./products.validation.js";
import {
  createProduct,
  deleteProduct,
  findProduct,
  getOwnedProduct,
  inspectUploadedFile,
  listAll,
  listMine,
  removeOrArchive,
  setStatus,
  toClient,
  updateProduct,
} from "./products.service.js";

const allowedTypes = [...new Set(Object.values(EXTENSION_TO_TYPE))].join(", ");

// ---------- seller ----------

export async function requestUploadUrl(req, res) {
  const fileName = clean(req.body?.fileName);
  const fileSize = Number(req.body?.fileSize);
  const fileType = fileTypeFromName(fileName);

  if (!fileType) {
    return res
      .status(400)
      .json({ message: `This file type is not allowed. Use: ${allowedTypes}` });
  }
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return res.status(400).json({ message: "The file looks empty" });
  }
  if (fileSize > MAX_FILE_BYTES) {
    return res
      .status(400)
      .json({ message: "The file must be 50 MB or smaller" });
  }

  const target = await createUploadTarget(buildFileKey(req.user.id, fileName));
  res.json({ ...target, bucket: bucketName(), fileType });
}

export async function createProductHandler(req, res) {
  const db = req.app.locals.db;

  const categories = (await listActiveCategories(db)).map((item) => item.name);
  const { errors, data } = validateProduct(req.body, categories);
  if (errors.length)
    return res.status(400).json({ message: errors[0], errors });

  const file = await inspectUploadedFile(req.user.id, data.fileKey);
  if (file.error) return res.status(400).json({ message: file.error });

  const product = await createProduct(db, req.user, data, file);
  res.status(201).json({
    message: "Product submitted for approval",
    product: toClient(product),
  });
}

export async function getMyProducts(req, res) {
  res.json(await listMine(req.app.locals.db, req.user.id, req.query));
}

export async function getMyProduct(req, res) {
  const product = await getOwnedProduct(
    req.app.locals.db,
    req.user.id,
    req.params.id,
  );
  if (!product) return res.status(404).json({ message: "Product not found" });
  res.json(toClient(product));
}

export async function updateProductHandler(req, res) {
  const db = req.app.locals.db;

  const existing = await getOwnedProduct(db, req.user.id, req.params.id);
  if (!existing) return res.status(404).json({ message: "Product not found" });
  if (existing.status === "archived") {
    return res
      .status(409)
      .json({ message: "Archived products cannot be edited" });
  }

  // The browser never sees the storage key, so a missing key means "keep the current file"
  const body = {
    ...req.body,
    fileKey: clean(req.body?.fileKey) || existing.fileKey,
  };

  const categories = (await listActiveCategories(db)).map((item) => item.name);
  const { errors, data } = validateProduct(body, categories);
  if (errors.length)
    return res.status(400).json({ message: errors[0], errors });

  // Only inspect the file when the seller replaced it
  let file = null;
  if (data.fileKey !== existing.fileKey) {
    file = await inspectUploadedFile(req.user.id, data.fileKey);
    if (file.error) return res.status(400).json({ message: file.error });
  }

  const result = await updateProduct(db, existing, data, file);
  res.json({
    message: result.resubmitted
      ? "Product updated and sent for approval again"
      : "Product updated successfully",
    status: result.status,
  });
}

export async function deleteProductHandler(req, res) {
  const db = req.app.locals.db;

  const product = await getOwnedProduct(db, req.user.id, req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found" });

  const outcome = await removeOrArchive(db, product);
  res.json({
    outcome,
    message:
      outcome === "archived"
        ? "This product has sales, so it was archived instead of deleted"
        : "Product deleted",
  });
}

// ---------- admin ----------

export async function adminListProducts(req, res) {
  res.json(await listAll(req.app.locals.db, req.query));
}

export async function adminGetProduct(req, res) {
  const product = await findProduct(req.app.locals.db, req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found" });
  res.json(toClient(product));
}

export async function adminSetStatus(req, res) {
  const db = req.app.locals.db;

  const status = clean(req.body?.status);
  if (!["approved", "rejected", "archived"].includes(status)) {
    return res
      .status(400)
      .json({ message: "Choose approved, rejected or archived" });
  }

  const reason = clean(req.body?.reason);
  if (status === "rejected" && (reason.length < 5 || reason.length > 300)) {
    return res
      .status(400)
      .json({ message: "Give a rejection reason of 5 to 300 characters" });
  }

  const product = await findProduct(db, req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found" });

  const changes = await setStatus(db, product, status, reason, req.user.email);

  const messages = {
    approved: "Product approved",
    rejected: "Product rejected",
    archived: "Product archived",
  };
  res.json({
    message: messages[status],
    product: toClient({ ...product, ...changes }),
  });
}

export async function adminDeleteProduct(req, res) {
  const db = req.app.locals.db;

  const product = await findProduct(db, req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found" });
  if (product.totalSales > 0) {
    return res.status(409).json({
      message: "This product has sales. Archive it instead of deleting it.",
    });
  }

  await deleteProduct(db, product);
  res.json({ message: "Product deleted" });
}

export { PRODUCT_STATUSES };
