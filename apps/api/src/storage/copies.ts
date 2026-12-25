import type { ImageSize } from "@questify/shared";
import type { Pool } from "pg";
import type { ObjectStore } from "#src/storage/client";
import { copyStored, ImageError, type Copies, type ImageGate } from "#src/storage/images";
import { keysKnown, RECONCILE_AGE_MS, RECONCILE_PAGE } from "#src/storage/reconcile";
import { copyKeysOf, rowKeyOf } from "#src/storage/small";

/**
 * How long one daily run may take, several hundred pictures; what is left waits for the next day's. Meanwhile the media loop
 * deletes nothing, and its alert (`QuestifyLoopStalled`) comes after five minutes without a finished run.
 */
export const COPIES_RUN_MS = 60_000;

export type CopiesDeps = Readonly<{
  /** The main database, which says whether a picture is still named. */
  pool: Pool;
  store: ObjectStore;
  now?: () => number;
  /** Whether the server is stopping: the run then ends after the picture at hand. */
  halted?: () => boolean;
  gate?: ImageGate;
}>;

/** `made` pictures got a copy, `unreadable` ones are no picture that can be read; `left`: the run ended before the last. */
export type CopiesResult = Readonly<{ made: number; unreadable: number; left: boolean }>;

type Lacking = Readonly<{ key: string; sizes: readonly ImageSize[] }>;

/** Every stored key written before `olderThan`, in key order, a page at a time. */
async function* storedKeys(store: ObjectStore, olderThan: Date): AsyncGenerator<string> {
  let after: string | null = null;
  for (;;) {
    const page: string[] = await store.keysPage(after, olderThan, RECONCILE_PAGE);
    yield* page;
    if (page.length < RECONCILE_PAGE) return;
    after = page[page.length - 1] ?? null;
  }
}

const folderOf = (key: string): string => key.slice(0, key.lastIndexOf("/"));

/** Each picture of `missing` (a copy's key and its picture's), with the sizes it lacks. */
function* lackingOf(missing: ReadonlyMap<string, string>): Generator<Lacking> {
  for (const key of new Set(missing.values())) {
    const sizes = copyKeysOf(key).filter(([, copy]) => missing.has(copy));
    yield { key, sizes: sizes.map(([size]) => size) };
  }
}

/**
 * The stored pictures that lack a copy. The keys of one kind in one event stand together, the pictures before the copies of
 * them, so no more is held than one such kind's copies that were not met yet.
 */
async function* lacking(store: ObjectStore, olderThan: Date): AsyncGenerator<Lacking> {
  const missing = new Map<string, string>();
  let folder = "";
  for await (const key of storedKeys(store, olderThan)) {
    const picture = rowKeyOf(key);
    if (folderOf(picture) !== folder) {
      yield* lackingOf(missing);
      missing.clear();
      folder = folderOf(picture);
    }
    if (picture !== key) missing.delete(key);
    else for (const [, copy] of copyKeysOf(key)) missing.set(copy, key);
  }
  yield* lackingOf(missing);
}

/**
 * Writes a picture's copies and answers whether they stay. A picture deleted while they were made would leave them behind:
 * they go at once, and so when nobody can say.
 */
async function keep(deps: CopiesDeps, key: string, copies: Copies): Promise<boolean> {
  const written: string[] = [];
  let named = false;
  try {
    for (const [size, copyKey] of copyKeysOf(key)) {
      const copy = copies[size];
      if (copy === undefined) continue;
      written.push(copyKey);
      await deps.store.put(copyKey, copy);
    }
    named = (await keysKnown(deps.pool, [key])).get(key) === true;
  } finally {
    if (!named) await deps.store.deleteMany(written);
  }
  return named;
}

/** Makes a picture's copies; false where there is none to make: the picture is no wider than they are, or gone by now. */
async function copyPicture(deps: CopiesDeps, { key, sizes }: Lacking): Promise<boolean> {
  const stored = await deps.store.get(key);
  if (stored === undefined) return false;
  const copies = await copyStored(stored.body, sizes, deps.gate);
  return Object.keys(copies).length > 0 && (await keep(deps, key, copies));
}

/** What one picture came to: nothing to write is `none`, and `stop` says that the gate has no place left. */
async function outcomeOf(
  deps: CopiesDeps,
  picture: Lacking,
): Promise<"made" | "none" | "unreadable" | "stop"> {
  try {
    return (await copyPicture(deps, picture)) ? "made" : "none";
  } catch (error) {
    if (!(error instanceof ImageError)) throw error;
    return error.kind === "busy" ? "stop" : "unreadable";
  }
}

/**
 * Gives stored pictures from before the copies they lack (small.ts), one after the other through the gate that uploads
 * pass: for COPIES_RUN_MS at most, and none any more once that gate has no place left. A picture that has its copies is not
 * read again, so the next day goes on where this one ended. One that needs none, because it is no wider than they are, is
 * looked at again each day, and so is one that cannot be read: it stays as it is and is counted.
 */
export async function makeCopies(deps: CopiesDeps): Promise<CopiesResult> {
  const now = deps.now ?? Date.now;
  const start = now();
  const over = () => deps.halted?.() === true || now() - start >= COPIES_RUN_MS;
  const count = { made: 0, unreadable: 0 };
  for await (const picture of lacking(deps.store, new Date(start - RECONCILE_AGE_MS))) {
    const outcome = over() ? "stop" : await outcomeOf(deps, picture);
    if (outcome === "stop") return { ...count, left: true };
    if (outcome !== "none") count[outcome] += 1;
  }
  return { ...count, left: false };
}
