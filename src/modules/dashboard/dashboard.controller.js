import {
  adminOverview,
  buyerOverview,
  sellerEarnings,
  sellerOverview,
  sellerSales,
} from "./dashboard.service.js";

const db = (req) => req.app.locals.db;

export async function buyerStats(req, res) {
  res.json(await buyerOverview(db(req), req.user));
}

export async function sellerStats(req, res) {
  res.json(await sellerOverview(db(req), req.user));
}

export async function sellerSalesList(req, res) {
  res.json(await sellerSales(db(req), req.user, req.query));
}

export async function sellerEarningsStats(req, res) {
  res.json(await sellerEarnings(db(req), req.user));
}

export async function adminStats(req, res) {
  res.json(await adminOverview(db(req)));
}