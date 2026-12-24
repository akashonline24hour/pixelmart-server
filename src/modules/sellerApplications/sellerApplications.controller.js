import { clean } from "../../utils/text.js";
import {
  listApplications,
  reviewApplication,
  submitApplication,
  validateApplication,
} from "./sellerApplications.service.js";

export function myApplication(req, res) {
  res.json({ application: req.user.sellerApplication });
}

export async function submit(req, res) {
  const db = req.app.locals.db;

  const { errors, data } = await validateApplication(db, req.body);
  if (errors.length)
    return res.status(400).json({ message: errors[0], errors });

  const result = await submitApplication(db, req.user, data);
  if (result.error)
    return res.status(result.status).json({ message: result.error });

  res.status(201).json({
    message: "Application submitted. An admin will review it soon.",
    application: result.application,
  });
}

export async function adminList(req, res) {
  res.json(await listApplications(req.app.locals.db, req.query));
}

export async function adminReview(req, res) {
  const action = clean(req.body?.action);
  if (!["approve", "reject"].includes(action)) {
    return res.status(400).json({ message: "Choose approve or reject" });
  }

  const note = clean(req.body?.note);
  if (action === "reject" && (note.length < 5 || note.length > 300)) {
    return res.status(400).json({
      message:
        "Give a reason of 5 to 300 characters, so the applicant knows what to fix",
    });
  }
  if (note.length > 300) {
    return res
      .status(400)
      .json({ message: "The note can be at most 300 characters" });
  }

  const result = await reviewApplication(
    req.app.locals.db,
    req.user,
    req.params.userId,
    action,
    note,
  );
  if (result.error)
    return res.status(result.status).json({ message: result.error });

  res.json({
    message:
      action === "approve"
        ? "Application approved. The user is now a seller."
        : "Application rejected",
    application: result.application,
  });
}
