// Must run after verifyToken, because it reads req.user
export function requireRole(...allowed) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
        code: "TOKEN_MISSING",
      });
    }
    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({
        message: "You do not have permission to do this",
        code: "FORBIDDEN_ROLE",
      });
    }
    next();
  };
}

export const verifyBuyer = requireRole("buyer");
export const verifySeller = requireRole("seller");
export const verifyAdmin = requireRole("admin");
