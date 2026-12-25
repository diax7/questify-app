import type { Pull } from "#src/api/use-fresh.ts";
import type { Read } from "#src/questify/use-read.ts";

/** One part of a page that reads several things: its read, and what there is to show of it now. */
export type Part<T> = Readonly<{ read: Read<T>; value: T | null | undefined }>;

/** `kept` is what stands there before the first answer: null for nothing, undefined while the phone still looks for it. */
export const partOf = <T>(read: Read<T>, kept: T | null | undefined): Part<T> => ({
  read,
  value: read.data ?? kept,
});

export type Together = Pull &
  Readonly<{
    /** Something could not be read, or cannot be now, and there is nothing from before to show: the page says so once. */
    missing: boolean;
    retry: () => void;
    retrying: boolean;
  }>;

/**
 * Several reads as one: a page says once that something is missing, tries all of it again with one button and with a pull.
 * `lost`: with no connection a first read has nothing to wait for, so the page says it at once.
 */
export const together = (parts: readonly Part<unknown>[], lost: boolean): Together => ({
  missing: parts.some(({ read, value }) => value === null && (read.failed || lost)),
  retry: () => parts.forEach(({ read }) => read.retry()),
  retrying: parts.some(({ read }) => read.retrying),
  pull: () => parts.forEach(({ read }) => read.pull()),
  pulling: parts.some(({ read }) => read.pulling),
});
