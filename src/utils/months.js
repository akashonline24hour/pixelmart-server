const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// The last `count` months, this one included, oldest first
export function lastMonths(count = 6) {
  const now = new Date();
  const months = [];

  for (let back = count - 1; back >= 0; back -= 1) {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1),
    );
    months.push({
      key: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`,
      label: MONTH_NAMES[start.getUTCMonth()],
      start,
    });
  }
  return months;
}

// Turns grouped rows ({ _id: "2026-03", ... }) into one entry per month.
// Months with no data get the values in `empty`, so a chart never has gaps.
export function fillMonths(months, rows, empty) {
  const byKey = new Map(rows.map((row) => [row._id, row]));

  return months.map(({ key, label }) => {
    const row = byKey.get(key);
    const values = {};
    for (const field of Object.keys(empty)) {
      values[field] = row?.[field] ?? empty[field];
    }
    return { key, month: label, ...values };
  });
}

export const round2 = (value) => Math.round((value ?? 0) * 100) / 100;
