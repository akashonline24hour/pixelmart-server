import { toObjectId } from "../../utils/ids.js";
import {
  createReview,
  deleteReview,
  getMyReviewState,
  latestReviews,
  listAll,
  listForProduct,
  listForSeller,
  listMine,
  listPendingReviews,
  removeReview,
  updateReview,
} from "./reviews.service.js";

const db = (req) => req.app.locals.db;

function reply(res, result, successBody, successStatus = 200) {
  if (result.error)
    return res.status(result.status).json({ message: result.error });
  return res.status(successStatus).json(successBody);
}

// ---------- public ----------

export async function latest(req, res) {
  res.json(await latestReviews(db(req)));
}

export async function productReviews(req, res) {
  if (!toObjectId(req.params.productId)) {
    return res.status(404).json({ message: "Product not found" });
  }
  res.json(await listForProduct(db(req), req.params.productId, req.query));
}

// ---------- buyer ----------

export async function myState(req, res) {
  if (!toObjectId(req.params.productId)) {
    return res.status(404).json({ message: "Product not found" });
  }
  res.json(await getMyReviewState(db(req), req.user, req.params.productId));
}

export async function myReviews(req, res) {
  res.json(await listMine(db(req), req.user.id, req.query));
}

export async function create(req, res) {
  const result = await createReview(db(req), req.user, req.body);
  reply(res, result, { message: "Thanks! Your review was published" }, 201);
}

export async function update(req, res) {
  const result = await updateReview(db(req), req.user, req.params.id, req.body);
  reply(res, result, { message: "Your review was updated" });
}

export async function remove(req, res) {
  const result = await deleteReview(db(req), req.user, req.params.id);
  reply(res, result, { message: "Your review was deleted" });
}

// ---------- seller ----------

export async function sellerReviews(req, res) {
  res.json(await listForSeller(db(req), req.user.id, req.query));
}

// ---------- admin ----------

export async function adminList(req, res) {
  res.json(await listAll(db(req), req.query));
}

export async function adminRemove(req, res) {
  const result = await removeReview(
    db(req),
    req.params.id,
    req.body?.reason,
    req.user.email,
  );
  reply(res, result, { message: "Review removed" });
}

export async function pendingReviews(req, res) {
  res.json(await listPendingReviews(db(req), req.user.id));
}
