import { createDownloadLink, listDownloads } from "./downloads.service.js";

export async function myDownloads(req, res) {
  res.json(await listDownloads(req.app.locals.db, req.user.id));
}

export async function download(req, res) {
  const result = await createDownloadLink(
    req.app.locals.db,
    req.user,
    req.params.productId,
  );
  if (result.error)
    return res.status(result.status).json({ message: result.error });
  res.json({ url: result.url, fileName: result.fileName });
}
