import { setTimeout as pause } from "node:timers/promises";

/** A value and the moment its read began. */
export type Good<T> = Readonly<{ at: number; value: T }>;

export type LastGood<T> = (
  /** Reads the value anew. */
  load: () => Promise<T>,
  /** Hears of a read that failed: nobody who asked is told. */
  failed: (error: unknown) => void,
) => Promise<Good<T> | undefined>;

/** How long to wait for a read: `waitMs` with a value from before, `firstMs` as long as there is none. */
export type Patience = Readonly<{ waitMs: number; firstMs: number }>;

/**
 * Keeps the last value that could be read. While it is younger than `keepMs`, it is the answer. After that the next to
 * ask has it read anew, and everybody who asks meanwhile shares that read; they wait `waitMs` for it and then take the
 * value from before, as they do when the read fails. As long as there is no value from before, they wait `firstMs`, and
 * undefined means that there is none yet: the read failed, or it still goes on. A value older than `goodForMs` counts as
 * none: for an answer that cannot say its age. A read that failed is not kept: the next to ask tries again.
 */
export function lastGood<T>(
  options: Patience & Readonly<{ keepMs: number; goodForMs?: number; now: () => number }>,
): LastGood<T> {
  const { goodForMs = Number.POSITIVE_INFINITY } = options;
  let good: Good<T> | undefined;
  let reading: Promise<void> | undefined;

  /** The last value while it is younger than `ms`. */
  const youngerThan = (ms: number) =>
    good !== undefined && options.now() - good.at < ms ? good : undefined;

  const readAnew = async (load: () => Promise<T>, failed: (error: unknown) => void) => {
    const at = options.now();
    try {
      good = { at, value: await load() };
    } catch (error) {
      failed(error);
    }
  };

  return async (load, failed) => {
    const fresh = youngerThan(options.keepMs);
    if (fresh !== undefined) {
      return fresh;
    }
    reading ??= readAnew(load, failed).finally(() => {
      reading = undefined;
    });
    const patience = youngerThan(goodForMs) === undefined ? options.firstMs : options.waitMs;
    await Promise.race([reading, pause(patience, undefined, { ref: false })]);
    return youngerThan(goodForMs);
  };
}
