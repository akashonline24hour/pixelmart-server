export const toCents = (amount) => Math.round(Number(amount) * 100);
export const fromCents = (cents) => cents / 100;

// Subtotal (regular prices), discount and total (what the buyer pays) for a list of items
export function summarize(items) {
  const subtotalCents = items.reduce(
    (sum, item) => sum + toCents(item.price),
    0,
  );
  const totalCents = items.reduce(
    (sum, item) => sum + toCents(item.finalPrice),
    0,
  );

  return {
    count: items.length,
    subtotal: fromCents(subtotalCents),
    discount: fromCents(subtotalCents - totalCents),
    total: fromCents(totalCents),
  };
}
