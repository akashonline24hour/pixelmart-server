export function listActiveCategories(db) {
  return db
    .collection("categories")
    .find({ active: true })
    .sort({ name: 1 })
    .project({ name: 1, slug: 1, description: 1 })
    .toArray();
}
