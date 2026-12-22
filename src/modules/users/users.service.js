export const USER_ROLES = ["buyer", "seller", "admin"];

export const usersCollection = (db) => db.collection("user");

export function countActiveAdmins(db) {
  return usersCollection(db).countDocuments({
    role: "admin",
    status: { $ne: "blocked" },
  });
}

// True when this user is the only active admin. Used before any demotion or block,
// so the platform can never end up without an administrator.
export async function isLastActiveAdmin(db, user) {
  if (user.role !== "admin" || user.status === "blocked") return false;
  return (await countActiveAdmins(db)) <= 1;
}
