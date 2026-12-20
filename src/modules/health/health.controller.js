export async function checkHealth(req, res) {
  await req.app.locals.db.command({ ping: 1 });
  res.json({ ok: true, database: req.app.locals.db.databaseName });
}
