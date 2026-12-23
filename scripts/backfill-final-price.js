import "dotenv/config";
import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set in .env");
  process.exit(1);
}

const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db(process.env.DB_NAME || "pixelmart");

  const result = await db
    .collection("products")
    .updateMany({ finalPrice: { $exists: false } }, [
      { $set: { finalPrice: { $ifNull: ["$discountPrice", "$price"] } } },
    ]);

  console.log(`Updated ${result.modifiedCount} products.`);
} finally {
  await client.close();
}
