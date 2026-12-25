import { clean } from "../../utils/text.js";
import {
  changeRole,
  changeStatus,
  getUserDetails,
  listUsers,
} from "./users.admin.service.js";

const db = (req) => req.app.locals.db;

export async function list(req, res) {
  res.json(await listUsers(db(req), req.query));
}

export async function details(req, res) {
  const result = await getUserDetails(db(req), req.params.id);
  if (!result) return res.status(404).json({ message: "User not found" });
  res.json(result);
}

export async function setRole(req, res) {
  const result = await changeRole(
    db(req),
    req.params.id,
    clean(req.body?.role),
  );
  if (result.error)
    return res.status(result.status).json({ message: result.error });
  res.json({
    message: `Role changed to ${result.user.role}`,
    user: result.user,
  });
}

export async function setStatus(req, res) {
  const result = await changeStatus(
    db(req),
    req.user,
    req.params.id,
    clean(req.body?.status),
  );
  if (result.error)
    return res.status(result.status).json({ message: result.error });
  res.json({
    message:
      result.user.status === "blocked" ? "User blocked" : "User unblocked",
    user: result.user,
  });
}
