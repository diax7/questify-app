import { describe, expect, it } from "vitest";
import { MemoryIdempotencyStore } from "#src/idempotency-store";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A finished answer for one key. */
const started = async (store: MemoryIdempotencyStore, scope: string, key = "k") => {
  await store.begin(scope, key, "h");
  await store.finish(scope, key, 201, '{"ok":true}', "application/json");
};

/** The in-memory idempotency store: first answer kept 24 hours, a retry replays it, a principal's answers forgotten. */
describe("MemoryIdempotencyStore", () => {
  it("answers new, then in progress, then the finished answer for the same request", async () => {
    const store = new MemoryIdempotencyStore();
    expect(await store.begin("player:a", "k", "h")).toEqual({ kind: "new" });
    expect(await store.begin("player:a", "k", "h")).toEqual({ kind: "in_progress" });
    await store.finish("player:a", "k", 201, '{"ok":true}', "application/json");
    expect(await store.begin("player:a", "k", "h")).toEqual({
      kind: "replay",
      status: 201,
      payload: '{"ok":true}',
      contentType: "application/json",
    });
    expect(await store.begin("player:a", "k", "other")).toEqual({ kind: "mismatch" });
  });

  it("ignores a finish for a key never begun, and forgets an aborted one", async () => {
    const store = new MemoryIdempotencyStore();
    await expect(store.finish("player:a", "k", 200, "{}", "application/json")).resolves.toBe(
      undefined,
    );
    expect(await store.begin("player:a", "k", "h")).toEqual({ kind: "new" });
    await store.abort("player:a", "k");
    expect(await store.begin("player:a", "k", "h")).toEqual({ kind: "new" });
  });

  it("starts over after 24 hours", async () => {
    let now = 0;
    const store = new MemoryIdempotencyStore(() => now);
    await started(store, "player:a");
    now = DAY_MS - 1;
    expect(await store.begin("player:a", "k", "h")).toMatchObject({ kind: "replay" });
    now = DAY_MS;
    expect(await store.begin("player:a", "k", "h")).toEqual({ kind: "new" });
  });

  it("forgets every answer of one scope and only that scope's", async () => {
    const store = new MemoryIdempotencyStore();
    await started(store, "player:a", "k1");
    await started(store, "player:a", "k2");
    await started(store, "player:ab");
    await started(store, "staff:a");
    await store.forget("player:a");
    expect(await store.begin("player:a", "k1", "h")).toEqual({ kind: "new" });
    expect(await store.begin("player:a", "k2", "h")).toEqual({ kind: "new" });
    expect(await store.begin("player:ab", "k", "h")).toMatchObject({ kind: "replay" });
    expect(await store.begin("staff:a", "k", "h")).toMatchObject({ kind: "replay" });
  });

  it("runs an aborted key again, with another request too: a refusal did nothing (ADR-848)", async () => {
    const store = new MemoryIdempotencyStore();
    await store.begin("player:a", "k", "h");
    await store.abort("player:a", "k");
    expect(await store.begin("player:a", "k", "other")).toEqual({ kind: "new" });
    await store.abort("player:a", "k");
    await store.abort("player:a", "k");
    expect(store.size).toEqual({ entries: 0, bytes: 0 });
  });

  it("frees the memory of yesterday's answers, however few requests come today", async () => {
    let now = 0;
    const store = new MemoryIdempotencyStore(() => now);
    for (let i = 0; i < 500; i += 1) {
      await started(store, `player:${i % 7}`, `k${i}`);
    }
    now = DAY_MS / 2;
    await started(store, "player:noon");
    const full = store.size.bytes;
    now = DAY_MS;
    await started(store, "player:next");
    // Noon's answer still replays, and what is left weighs what two answers weigh.
    expect(store.size).toEqual({ entries: 2, bytes: (full / 501) * 2 });
    expect(await store.begin("player:noon", "k", "h")).toMatchObject({ kind: "replay" });
  });

  it("keeps the order by age when an expired key is used again", async () => {
    let now = 0;
    const store = new MemoryIdempotencyStore(() => now);
    await started(store, "player:a");
    now = 10_000;
    await started(store, "player:b");
    // Cleaned up at this moment: nothing expired yet, so the next clean-up is a minute away.
    now = DAY_MS - 1;
    await started(store, "player:c");
    now = DAY_MS + 5_000;
    await started(store, "player:a");
    now = DAY_MS + 70_000;
    await started(store, "player:d");
    // Only b expired: a was used again after it and is younger, though its key is older.
    expect(store.size.entries).toBe(3);
    expect(await store.begin("player:a", "k", "h")).toMatchObject({ kind: "replay" });
    expect(await store.begin("player:b", "k", "h")).toEqual({ kind: "new" });
  });

  it("holds no more than its room: the oldest answers go first, and an action still running never", async () => {
    const store = new MemoryIdempotencyStore(() => 0, 100_000);
    expect(await store.begin("player:slow", "k", "h")).toEqual({ kind: "new" });
    let most = 0;
    for (let i = 0; i < 1000; i += 1) {
      await started(store, "player:a", `k${i}`);
      most = Math.max(most, store.size.bytes);
    }
    expect(most).toBeLessThanOrEqual(100_000);
    // Dropped in batches of a tenth, so between nine tenths and all of the room is in use.
    expect(store.size.bytes).toBeGreaterThan(88_000);
    expect(await store.begin("player:slow", "k", "h")).toEqual({ kind: "in_progress" });
    const kept = [];
    for (let i = 0; i < 1000; i += 1) {
      const answer = await store.begin("player:a", `k${i}`, "h");
      if (answer.kind === "replay") {
        kept.push(i);
      } else {
        await store.abort("player:a", `k${i}`);
      }
    }
    expect(kept.length).toBeGreaterThan(100);
    expect(kept).toEqual(Array.from({ length: kept.length }, (_, i) => 1000 - kept.length + i));
  });

  it("counts an answer by its own length, so a few long ones fill the room too", async () => {
    const store = new MemoryIdempotencyStore(() => 0, 100_000);
    for (let i = 0; i < 20; i += 1) {
      await store.begin("staff:a", `k${i}`, "h");
      await store.finish("staff:a", `k${i}`, 200, "x".repeat(10_000), "application/json");
    }
    expect(store.size.entries).toBeLessThanOrEqual(4);
    expect(store.size.bytes).toBeLessThanOrEqual(100_000);
    expect(await store.begin("staff:a", "k19", "h")).toMatchObject({ kind: "replay" });
  });

  it("counts nothing twice and nothing after it is gone", async () => {
    const store = new MemoryIdempotencyStore();
    await started(store, "player:a", "k1");
    const one = store.size.bytes;
    await store.finish("player:a", "k1", 201, '{"ok":true}', "application/json");
    expect(store.size).toEqual({ entries: 1, bytes: one });
    await started(store, "player:a", "k2");
    await started(store, "player:b", "k1");
    expect(store.size).toEqual({ entries: 3, bytes: one * 3 });
    await store.forget("player:a");
    await store.forget("player:nobody");
    expect(store.size).toEqual({ entries: 1, bytes: one });
    await store.forget("player:b");
    expect(store.size).toEqual({ entries: 0, bytes: 0 });
  });
});
