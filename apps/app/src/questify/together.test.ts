import { describe, expect, it, vi } from "vitest";
import { partOf, together } from "#src/questify/together.ts";
import type { Read } from "#src/questify/use-read.ts";

const read = <T>(data: T | null, more: Partial<Read<T>> = {}): Read<T> => ({
  data,
  failed: false,
  retrying: false,
  retry: vi.fn(),
  pulling: false,
  pull: vi.fn(),
  ...more,
});

const page = (parts: Parameters<typeof together>[0], lost = false) => together(parts, lost);

describe("several reads of one page", () => {
  it("miss something only when a read failed and nothing from before is there", () => {
    const failed = { failed: true };
    expect(page([partOf(read(null), null), partOf(read([1]), null)]).missing).toBe(false);
    expect(page([partOf(read([1], failed), null)]).missing).toBe(false);
    expect(page([partOf(read(null, failed), [2])]).missing).toBe(false);
    expect(page([partOf(read([1]), null), partOf(read(null, failed), null)]).missing).toBe(true);
  });

  it("wait for what the phone still looks for before they say that something is missing", () => {
    const failed = read<number[]>(null, { failed: true });
    expect(page([partOf(failed, undefined)]).missing).toBe(false);
    expect(page([partOf(failed, null)]).missing).toBe(true);
  });

  it("say at once that nothing can be read without a connection, but keep what is there", () => {
    expect(page([partOf(read(null), null)], true).missing).toBe(true);
    expect(page([partOf(read(null), undefined)], true).missing).toBe(false);
    expect(page([partOf(read([1]), null), partOf(read(null), [2])], true).missing).toBe(false);
  });

  it("show the answer, and what was kept until it is here", () => {
    expect(partOf(read(null), [2]).value).toEqual([2]);
    expect(partOf(read([1]), [2]).value).toEqual([1]);
  });

  it("are tried again and pulled all at once, and are busy while one of them is", () => {
    const [one, two] = [read([1]), read([2], { retrying: true, pulling: true })];
    const both = page([partOf(one, null), partOf(two, null)]);
    both.retry();
    both.pull();
    for (const part of [one, two]) {
      expect(part.retry).toHaveBeenCalledTimes(1);
      expect(part.pull).toHaveBeenCalledTimes(1);
    }
    expect(both).toMatchObject({ retrying: true, pulling: true });
  });
});
