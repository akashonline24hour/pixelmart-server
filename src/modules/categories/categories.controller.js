import { listActiveCategories } from "./categories.service.js";

export async function getCategories(req, res) {
  res.json(await listActiveCategories(req.app.locals.db));
}
