const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** What an answer takes besides its body: its ids, the request's hash and the room both maps need (measured). */
const ENTRY_BYTES = 600;

/**
 * Room for all remembered answers together (ADR-848): about 43,000 of the usual 850 letters. That is the last seven
 * minutes at 100 actions a second, and most of an ordinary event's day.
 */
const MAX_BYTES = 100_000_000;

export type BeginResult =
  | { kind: "new" }
  | { kind: "replay"; status: number; payload: string; contentType: string }
  | { kind: "in_progress" }
  | { kind: "mismatch" };

/** Remembers the answer of an action that was done, for 24 hours, so a retry can never run it twice. */
export interface IdempotencyStore {
  begin(scope: string, key: string, requestHash: string): Promise<BeginResult>;
  finish(
    scope: string,
    key: string,
    status: number,
    payload: string,
    contentType: string,
  ): Promise<void>;
  /** Frees a key whose action was refused or failed: the same key may be sent again and is judged afresh. */
  abort(scope: string, key: string): Promise<void>;
  /** Drops every answer remembered for one principal (a deleted player's, T-217). */
  forget(scope: string): Promise<void>;
}

type Answer = Readonly<{ status: number; payload: string; contentType: string }>;

type Entry = Readonly<{ scope: string; hash: string; expiresAt: number }> & {
  /** Undefined while the action still runs. */
  answer?: Answer;
};

const idOf = (scope: string, key: string): string => `${scope}\u0000${key}`;

/** A text with one Arabic letter in it takes two bytes for every letter; most answers have one. */
const textBytes = (text = ""): number => 2 * text.length;

function resultOf({ hash, answer }: Entry, requestHash: string): BeginResult {
  if (hash !== requestHash) {
    return { kind: "mismatch" };
  }
  if (answer === undefined) {
    return { kind: "in_progress" };
  }
  return { kind: "replay", ...answer };
}

/**
 * In-memory store: one copy of the server, answers kept 24 hours or until the room runs out, the oldest dropped first
 * (ADR-848). The hard guarantee for points is the unique key inside the completion transaction (T-105); this store
 * stays a convenience for other unsafe actions.
 */
export class MemoryIdempotencyStore implements IdempotencyStore {
  /** By age: every entry lives equally long and joins at the end, so the first one is the next to expire. */
  private readonly entries = new Map<string, Entry>();
  private readonly idsByScope = new Map<string, Set<string>>();
  private bytes = 0;
  private nextCleanUpAt = 0;

  constructor(
    private readonly now: () => number = Date.now,
    private readonly maxBytes: number = MAX_BYTES,
  ) {}

  /** Entries held and the memory they are counted as. */
  get size(): Readonly<{ entries: number; bytes: number }> {
    return { entries: this.entries.size, bytes: this.bytes };
  }

  begin(scope: string, key: string, requestHash: string): Promise<BeginResult> {
    const now = this.now();
    this.dropExpired(now);
    const id = idOf(scope, key);
    const existing = this.entries.get(id);
    if (existing !== undefined && existing.expiresAt > now) {
      return Promise.resolve(resultOf(existing, requestHash));
    }
    // An expired entry leaves before its key joins again, at the end: the order by age holds.
    this.drop(id);
    this.entries.set(id, { scope, hash: requestHash, expiresAt: now + DAY_MS });
    this.bytes += ENTRY_BYTES;
    const ids = this.idsByScope.get(scope);
    if (ids === undefined) {
      this.idsByScope.set(scope, new Set([id]));
    } else {
      ids.add(id);
    }
    return Promise.resolve({ kind: "new" });
  }

  finish(
    scope: string,
    key: string,
    status: number,
    payload: string,
    contentType: string,
  ): Promise<void> {
    const entry = this.entries.get(idOf(scope, key));
    if (entry !== undefined) {
      this.bytes += textBytes(payload) - textBytes(entry.answer?.payload);
      entry.answer = { status, payload, contentType };
      this.makeRoom();
    }
    return Promise.resolve();
  }

  abort(scope: string, key: string): Promise<void> {
    this.drop(idOf(scope, key));
    return Promise.resolve();
  }

  forget(scope: string): Promise<void> {
    for (const id of this.idsByScope.get(scope) ?? []) {
      this.drop(id);
    }
    return Promise.resolve();
  }

  /** Once a minute: reaching the first entry of a large map that lost many is slow, too slow for every request. */
  private dropExpired(now: number): void {
    if (now < this.nextCleanUpAt) {
      return;
    }
    this.nextCleanUpAt = now + MINUTE_MS;
    for (const [id, entry] of this.entries) {
      if (entry.expiresAt > now) {
        return;
      }
      this.drop(id);
    }
  }

  /**
   * A full store drops its oldest answers until a tenth of the room is free, in one go for the same reason (67 µs a
   * request one by one, 2 µs this way). An action that still runs stays: without its entry a retry would run it twice.
   */
  private makeRoom(): void {
    if (this.bytes <= this.maxBytes) {
      return;
    }
    for (const [id, entry] of this.entries) {
      if (this.bytes <= this.maxBytes * 0.9) {
        return;
      }
      if (entry.answer !== undefined) {
        this.drop(id);
      }
    }
  }

  private drop(id: string): void {
    const entry = this.entries.get(id);
    if (entry === undefined) {
      return;
    }
    this.entries.delete(id);
    this.bytes -= ENTRY_BYTES + textBytes(entry.answer?.payload);
    const ids = this.idsByScope.get(entry.scope);
    ids?.delete(id);
    if (ids?.size === 0) {
      this.idsByScope.delete(entry.scope);
    }
  }
}
