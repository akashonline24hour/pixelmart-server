import { createRemoteJWKSet, jwtVerify } from "jose";

const ROLES = ["buyer", "seller", "admin"];
let jwks;

function authUrl() {
  return (process.env.AUTH_URL || "").replace(/\/+$/, "");
}

// The public keys that Better Auth publishes. Downloaded once, then cached.
function getKeys() {
  const url = authUrl();
  if (!url) throw new Error("AUTH_URL is not set");
  jwks ??= createRemoteJWKSet(new URL(`${url}/api/auth/jwks`));
  return jwks;
}

export default async function verifyToken(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({
      message: "Authentication required",
      code: "TOKEN_MISSING",
    });
  }

  let keys;
  try {
    keys = getKeys();
  } catch (err) {
    return next(err); // a server setting is missing, not the caller's fault
  }

  // 1. Check the token itself: signature, expiry, issuer and audience
  let email;
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: authUrl(),
      audience: authUrl(),
    });
    email =
      typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    if (!email) throw new Error("Token has no email");
  } catch (err) {
    console.error("Token verification failed:", err.code || err.message);
    const expired = err.code === "ERR_JWT_EXPIRED";
    return res.status(401).json({
      message: expired
        ? "Your session has expired. Please log in again."
        : "Invalid token",
      code: expired ? "TOKEN_EXPIRED" : "TOKEN_INVALID",
    });
  }

  // 2. Load the current user. The role and status come from the database only.
  try {
    const user = await req.app.locals.db.collection("user").findOne({ email });

    if (!user) {
      return res
        .status(401)
        .json({ message: "Account not found", code: "ACCOUNT_NOT_FOUND" });
    }
    if (user.status === "blocked") {
      return res.status(403).json({
        message: "Your account has been blocked. Please contact support.",
        code: "ACCOUNT_BLOCKED",
      });
    }

    req.user = {
      id: String(user._id),
      email: user.email,
      name: user.name || "",
      image: user.image || "",
      phone: user.phone || "",
      bio: user.bio || "",
      role: ROLES.includes(user.role) ? user.role : "buyer",
      status: user.status || "active",
      sellerApplication: user.sellerApplication ?? null,
      createdAt: user.createdAt,
    };
    next();
  } catch (err) {
    next(err);
  }
}
