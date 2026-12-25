/**
 * What one address may ask of the public picture door (ADR-854 point 6). A venue's guests share one address: 20 page views
 * a second (ADR-847) with 15 pictures each. The page asks for a picture only after the card named it, so an honest visitor
 * sends no wrong code here; 60 in ten minutes add a tenth to what the card's own budget lets an address guess, and that
 * budget is neither read nor written.
 */
export const PICTURE_LIMITS = {
  perMinute: 18_000,
  wrongCodes: 60,
  wrongCodesWindowMs: 600_000,
} as const;
const MINUTE_MS = 60_000;
/** Past this many addresses a window's counts are emptied rather than grown. */
const MAP_CAP = 20_000;

/** Which window of `windowMs` it is at `now`, and the seconds until the next one. */
const windowAt = (windowMs: number, now: number): number => Math.floor(now / windowMs);
const secondsLeft = (windowMs: number, now: number): number =>
  Math.max(1, Math.ceil(((windowAt(windowMs, now) + 1) * windowMs - now) / 1000));

/** Counts per address in one fixed window (the shape of `cheers/flood.ts`). */
function createCounts(windowMs: number, now: () => number) {
  const counts = new Map<string, number>();
  let window = windowAt(windowMs, now());
  const turn = () => {
    const current = windowAt(windowMs, now());
    if (current !== window || counts.size >= MAP_CAP) {
      window = current;
      counts.clear();
    }
  };
  return {
    add: (key: string): number => {
      turn();
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return count;
    },
    of: (key: string): number => {
      turn();
      return counts.get(key) ?? 0;
    },
  };
}

/** The keys added in this window or the one before; a full window ends early and becomes the one before. */
function createRecent(windowMs: number, now: () => number) {
  let window = windowAt(windowMs, now());
  let current = new Set<string>();
  let before = new Set<string>();
  const turn = () => {
    const at = windowAt(windowMs, now());
    if (at === window && current.size < MAP_CAP) {
      return;
    }
    before = at - window > 1 ? new Set() : current;
    current = new Set();
    window = at;
  };
  return {
    add: (key: string): void => {
      turn();
      current.add(key);
    },
    has: (key: string): boolean => {
      turn();
      return current.has(key) || before.has(key);
    },
  };
}

export type PictureLimits = Readonly<{
  /** Counts one picture: undefined while the address is under its limit, else the seconds until the minute ends. */
  take: (address: string) => number | undefined;
  /**
   * Undefined while the address may ask for this code: it has wrong codes left, or it opened the code lately. Else the
   * seconds until its wrong codes count from zero; until then it only sees events of the public list.
   */
  heldBack: (address: string, code: string) => number | undefined;
  /** The address asked for a code that names an event. */
  opened: (address: string, code: string) => void;
  /** The address asked for a code that names nothing. */
  missed: (address: string) => void;
}>;

const pair = (address: string, code: string): string => `${address} ${code.toLowerCase()}`;

/** The door's three counts, in this server's memory: a picture writes nothing to the database. */
export function createPictureLimits(now: () => number = Date.now): PictureLimits {
  const { perMinute, wrongCodes, wrongCodesWindowMs } = PICTURE_LIMITS;
  const asked = createCounts(MINUTE_MS, now);
  const wrong = createCounts(wrongCodesWindowMs, now);
  const known = createRecent(wrongCodesWindowMs, now);
  return {
    take: (address) =>
      asked.add(address) <= perMinute ? undefined : secondsLeft(MINUTE_MS, now()),
    heldBack: (address, code) =>
      wrong.of(address) < wrongCodes || known.has(pair(address, code))
        ? undefined
        : secondsLeft(wrongCodesWindowMs, now()),
    opened: (address, code) => known.add(pair(address, code)),
    missed: (address) => {
      wrong.add(address);
    },
  };
}
