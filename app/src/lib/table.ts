export type SortDirection = "asc" | "desc";
export interface Sort {
  column: string;
  direction: SortDirection;
}

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

/** Sorts by a text value. Empty values go last in both directions. */
export function sortRows<Row>(
  rows: readonly Row[],
  value: (row: Row) => string,
  direction: SortDirection,
): Row[] {
  const sign = direction === "asc" ? 1 : -1;
  return rows.toSorted((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (!x || !y) return Number(!x) - Number(!y);
    return sign * collator.compare(x, y);
  });
}

/** Keeps the rows that contain every word of the search, in any of the values. */
export function searchRows<Row>(
  rows: readonly Row[],
  values: (row: Row) => string[],
  search: string,
): Row[] {
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...rows];
  return rows.filter((row) => {
    const text = values(row).join("\n").toLocaleLowerCase();
    return words.every((word) => text.includes(word));
  });
}
