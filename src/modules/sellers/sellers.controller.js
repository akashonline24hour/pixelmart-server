import {
  getSellerProfile,
  listFeaturedSellers,
  listSellerProducts,
} from "./sellers.service.js";

export async function featuredSellers(req, res) {
  res.json(await listFeaturedSellers(req.app.locals.db));
}

export async function sellerProfile(req, res) {
  const seller = await getSellerProfile(req.app.locals.db, req.params.id);
  if (!seller) return res.status(404).json({ message: "Seller not found" });
  res.json(seller);
}

export async function sellerProducts(req, res) {
  const db = req.app.locals.db;
  const seller = await getSellerProfile(db, req.params.id);
  if (!seller) return res.status(404).json({ message: "Seller not found" });
  res.json(await listSellerProducts(db, seller.id, req.query));
}
