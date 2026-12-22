import "dotenv/config";
import { MongoClient } from "mongodb";

const CATEGORIES = [
  {
    name: "Website Templates",
    description: "Ready-to-use website and landing page templates",
  },
  {
    name: "UI Kits",
    description: "Design systems and interface component kits",
  },
  {
    name: "Source Code",
    description: "Application and script packages with source code",
  },
  {
    name: "Graphics",
    description: "Logos, patterns, backgrounds and design assets",
  },
  {
    name: "Illustrations",
    description: "Vector and raster illustration packs",
  },
  {
    name: "E-books",
    description: "Guides, courses and written resources",
  },
  {
    name: "Presentation Templates",
    description: "Slide decks for business and education",
  },
  {
    name: "Icons & Fonts",
    description: "Icon sets and typefaces",
  },
];

const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set in .env");
  process.exit(1);
}

const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db(process.env.DB_NAME || "pixelmart");
  const categories = db.collection("categories");

  for (const category of CATEGORIES) {
    await categories.updateOne(
      { slug: slugify(category.name) },
      {
        $set: {
          name: category.name,
          description: category.description,
          active: true,
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true },
    );
  }
  console.log(`Seeded ${CATEGORIES.length} categories.`);
} finally {
  await client.close();
}
