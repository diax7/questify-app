/** Where a row stands, from the top of its list. */
export type RowBox = Readonly<{ top: number; height: number }>;

/** The place a carried row would take: it changes places with a neighbour once it covers half of it. */
export function placeOver(rows: readonly RowBox[], from: number, moved: number): number {
  const own = rows[from];
  if (own === undefined) {
    return from;
  }
  const top = own.top + moved;
  const bottom = top + own.height;
  const middle = (row: RowBox) => row.top + row.height / 2;
  const over = rows.slice(0, from).findIndex((row) => top < middle(row));
  if (over !== -1) {
    return over;
  }
  return from + rows.slice(from + 1).filter((row) => bottom > middle(row)).length;
}

/** How far each row makes way while the one at `from` is held over the place `to`. */
export function asideOf(rows: readonly RowBox[], from: number, to: number): number[] {
  const room = rows[from]?.height ?? 0;
  return rows.map((_row, index) => {
    if (index > from && index <= to) return -room;
    if (index < from && index >= to) return room;
    return 0;
  });
}

/** How far the page scrolls in one frame while a row is held near the window's edge; 0 away from it. */
export function scrollStep(y: number, height: number, edge: number): number {
  const above = edge - y;
  const below = y - (height - edge);
  const deep = Math.max(above, below);
  if (deep <= 0) {
    return 0;
  }
  const step = Math.min(14, 2 + deep / 6);
  return above > below ? -step : step;
}
