import {
  exploreProducts,
  getFeatured,
  getPublicProduct,
  getRecent,
  getTrending,
} from "./products.public.service.js";

export async function explore(req, res) {
  res.json(await exploreProducts(req.app.locals.db, req.query));
}

export async function featured(req, res) {
  res.json(await getFeatured(req.app.locals.db));
}

export async function trending(req, res) {
  res.json(await getTrending(req.app.locals.db));
}

export async function recent(req, res) {
  res.json(await getRecent(req.app.locals.db));
}

export async function productDetails(req, res) {
  const product = await getPublicProduct(req.app.locals.db, req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found" });
  res.json(product);
}
