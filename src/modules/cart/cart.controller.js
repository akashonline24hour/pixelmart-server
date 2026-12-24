import {
  addToCart,
  getCart,
  getCartCount,
  removeFromCart,
} from "./cart.service.js";

export async function showCart(req, res) {
  res.json(await getCart(req.app.locals.db, req.user));
}

export async function cartCount(req, res) {
  res.json({ count: await getCartCount(req.app.locals.db, req.user) });
}

export async function addItem(req, res) {
  const result = await addToCart(
    req.app.locals.db,
    req.user,
    String(req.body?.productId ?? ""),
  );
  if (result.error)
    return res.status(result.status).json({ message: result.error });

  res
    .status(result.added ? 201 : 200)
    .json({
      message: result.added ? "Added to your cart" : "Already in your cart",
    });
}

export async function removeItem(req, res) {
  await removeFromCart(req.app.locals.db, req.user, req.params.productId);
  res.json({ message: "Removed from your cart" });
}
