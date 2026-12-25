import { MongoClient } from "mongodb";

let client;
let dbPromise;

// [collection, keys, options]. Add a line here whenever a module needs a new index.
const INDEXES = [
  ["user", { email: 1 }, {}],
  ["user", { role: 1, status: 1 }, {}],
  ["categories", { slug: 1 }, { unique: true }],
  ["products", { sellerId: 1, createdAt: -1 }, {}],
  ["products", { status: 1, createdAt: -1 }, {}],
  ["products", { status: 1, category: 1, finalPrice: 1 }, {}],
  ["products", { status: 1, finalPrice: 1 }, {}],
  ["products", { status: 1, totalSales: -1 }, {}],
  ["products", { status: 1, ratingAverage: -1 }, {}],
  ["products", { status: 1, fileType: 1 }, {}],
  ["products", { sellerId: 1, status: 1 }, {}],
  ["orders", { buyerId: 1, createdAt: -1 }, {}],
  ["orders", { orderNumber: 1 }, { unique: true }],
  [
    "orders",
    { stripeSessionId: 1 },
    {
      unique: true,
      partialFilterExpression: { stripeSessionId: { $type: "string" } },
    },
  ],
  ["orders", { paymentStatus: 1, createdAt: -1 }, {}],
  ["orders", { "items.sellerId": 1, paymentStatus: 1, createdAt: -1 }, {}],
  ["payments", { stripeSessionId: 1 }, { unique: true }],
  ["payments", { transactionId: 1 }, {}],
  ["payments", { status: 1, createdAt: -1 }, {}],
  ["payments", { buyerId: 1, createdAt: -1 }, {}],
  ["reviews", { productId: 1, buyerId: 1 }, { unique: true }],
  ["reviews", { productId: 1, status: 1, createdAt: -1 }, {}],
  ["reviews", { sellerId: 1, status: 1, createdAt: -1 }, {}],
  ["reviews", { buyerId: 1, createdAt: -1 }, {}],
  ["reviews", { status: 1, createdAt: -1 }, {}],
  [
    "user",
    { "sellerApplication.status": 1, "sellerApplication.submittedAt": -1 },
    { partialFilterExpression: { sellerApplication: { $exists: true } } },
  ],
  ["orders", { buyerId: 1, paymentStatus: 1, paidAt: -1 }, {}],
  ["orders", { "items.sellerId": 1, paymentStatus: 1, paidAt: -1 }, {}],
  ["user", { createdAt: -1 }, {}],
  ["orders", { status: 1, createdAt: -1 }, {}],
  ["orders", { buyerEmail: 1 }, {}],
  ["payments", { createdAt: -1 }, {}],
];

async function ensureIndexes(db) {
  for (const [collection, keys, options] of INDEXES) {
    try {
      await db.collection(collection).createIndex(keys, options);
    } catch (err) {
      // One failing index must not block the others
      console.error(`Could not create index on ${collection}:`, err.message);
    }
  }
}

// One shared connection, opened on the first request and reused afterwards.
// This works locally and on Vercel (serverless).
export function getDb() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME || "pixelmart";

  if (!uri) throw new Error("MONGODB_URI is not set");

  if (!dbPromise) {
    client = new MongoClient(uri);
    dbPromise = client
      .connect()
      .then(async () => {
        const db = client.db(dbName);
        await ensureIndexes(db);
        console.log(`Connected to MongoDB (${dbName})`);
        return db;
      })
      .catch((err) => {
        dbPromise = undefined; // allow a retry on the next request
        throw err;
      });
  }

  return dbPromise;
}
