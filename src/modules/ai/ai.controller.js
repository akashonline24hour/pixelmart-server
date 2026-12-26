import { clean } from "../../utils/text.js";
import { AiError, recommend } from "./ai.service.js";

export async function recommendProducts(req, res) {
  const message = clean(req.body?.message);
  if (message.length < 3 || message.length > 300) {
    return res
      .status(400)
      .json({ message: "Describe what you need in 3 to 300 characters" });
  }

  try {
    res.json(await recommend(req.app.locals.db, message));
  } catch (err) {
    if (err instanceof AiError) {
      return res.status(err.status).json({ message: err.message });
    }
    throw err;
  }
}
