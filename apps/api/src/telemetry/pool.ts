import type { Pool } from "pg";
import type { PoolName } from "#src/telemetry/attributes";
import { gaugeSources } from "#src/telemetry/instruments";

/**
 * Reports a connection pool's size, idle count and waiting count (`questify.db.pool.connections`). A pool that has
 * clients waiting is the first sign of a slow database (`database.busy` answers follow). Returns the call that stops
 * watching it.
 */
export function watchPool(name: PoolName, pool: Pool): () => void {
  gaugeSources.pools.set(name, pool);
  return () => {
    if (gaugeSources.pools.get(name) === pool) {
      gaugeSources.pools.delete(name);
    }
  };
}

const MEDIA_SIZE_INTERVAL_MS = 10 * 60 * 1000;

/**
 * The worker samples the media database on its first pass and at most every ten minutes (ADR-841).
 * Collections read the last successful sample. A failure leaves it unchanged, matching the
 * cumulative exporter's behavior, and never reports a missing reading as zero.
 */
export function watchMediaDbSize(pool: Pool, onFailure: () => void, now = Date.now) {
  const sample: { bytes?: number } = {};
  gaugeSources.mediaDb = sample;
  let nextAt = Number.NEGATIVE_INFINITY;

  const refresh = async (): Promise<void> => {
    const at = now();
    if (at < nextAt) return;
    nextAt = at + MEDIA_SIZE_INTERVAL_MS;
    try {
      // pg returns a bigint as text, including sizes above 4 GiB.
      const { rows } = await pool.query<{ bytes: string }>(
        "SELECT pg_database_size(current_database()) AS bytes",
      );
      const raw = rows[0]?.bytes;
      const bytes = Number(raw);
      if (typeof raw !== "string" || !/^\d+$/.test(raw) || !Number.isSafeInteger(bytes)) {
        throw new Error("Invalid media database size");
      }
      sample.bytes = bytes;
    } catch {
      onFailure();
    }
  };
  const stop = (): void => {
    if (gaugeSources.mediaDb === sample) gaugeSources.mediaDb = undefined;
  };
  return { refresh, stop };
}
