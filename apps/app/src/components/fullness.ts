/** How full a bar is, from 0 to 1. A goal of nothing is full, and a wrong number never overflows. */
export function fullness(value: number, goal: number): number {
  if (goal <= 0) return 1;
  return Math.min(1, Math.max(0, value / goal));
}
