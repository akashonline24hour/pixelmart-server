import "dotenv/config";
import { MongoClient } from "mongodb";

const ROLES = ["buyer", "seller", "admin"];
const [emailArg, roleArg] = process.argv.slice(2);

if (!emailArg || !ROLES.includes(roleArg)) {
  console.log("Usage: npm run set-role -- <email> <buyer|seller|admin>");
  process.exit(1);
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set in .env");
  process.exit(1);
}

const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db(process.env.DB_NAME || "pixelmart");
  const users = db.collection("user");
  const email = emailArg.trim().toLowerCase();

  const user = await users.findOne({ email });

  if (!user) {
    console.error(
      `No user found with email ${email}. Register it on the website first.`,
    );
    process.exitCode = 1;
  } else if (user.role === "admin" && roleArg !== "admin") {
    const activeAdmins = await users.countDocuments({
      role: "admin",
      status: { $ne: "blocked" },
    });
    if (activeAdmins <= 1) {
      console.error(
        "This is the only active admin. Create another admin first.",
      );
      process.exitCode = 1;
    } else {
      await users.updateOne(
        { email },
        { $set: { role: roleArg, updatedAt: new Date() } },
      );
      console.log(`Done. ${email} is now: ${roleArg}`);
    }
  } else {
    await users.updateOne(
      { email },
      { $set: { role: roleArg, updatedAt: new Date() } },
    );
    console.log(`Done. ${email} is now: ${roleArg}`);
  }
} finally {
  await client.close();
}
