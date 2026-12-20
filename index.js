import "dotenv/config";
import app from "./src/app.js";

const port = process.env.PORT || 5000;

// Local development only. Vercel imports the exported app instead.
if (!process.env.VERCEL) {
  app.listen(port, () => console.log(`PixelMart API running on port ${port}`));
}

export default app;
