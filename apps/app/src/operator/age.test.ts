import { expect, it } from "vitest";
import { ageOf } from "#src/operator/age.ts";

const NOW = Date.parse("2026-12-24T18:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

it.each([
  [0, "crew.minutes", 1],
  [12.9, "crew.minutes", 12],
  [59, "crew.minutes", 59],
  [60, "crew.hours", 1],
  [60 * 23 + 59, "crew.hours", 23],
  [60 * 24, "crew.days", 1],
  [60 * 24 * 9, "crew.days", 9],
])("%s minutes ago is %s: %s", (minutes, unit, count) => {
  expect(ageOf(ago(minutes), NOW)).toEqual({ unit, count });
});

it("counts from now for a phone whose clock is behind, and says nothing of a time it cannot read", () => {
  expect(ageOf(ago(-5), NOW)).toEqual({ unit: "crew.minutes", count: 1 });
  expect(ageOf("yesterday", NOW)).toBeNull();
});
