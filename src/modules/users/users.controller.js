// The logged-in user, exactly as the server sees them
export function getMe(req, res) {
  res.json({ user: req.user });
}
