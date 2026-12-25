import { expect } from "vitest";

/**
 * Reads an answer by its shared shape and fails when it says anything the shape does not name. The shapes the app reads
 * are open: they drop what they do not know, so `parse` alone never notices a field that should not be there.
 */
export function exactly<T>(shape: Readonly<{ parse: (body: unknown) => T }>, body: unknown): T {
  const read = shape.parse(body);
  expect(read).toEqual(body);
  return read;
}
