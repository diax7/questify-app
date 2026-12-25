import { expect, it } from "vitest";
import { watchMediaDbSize } from "#src/telemetry/pool";
import { startMediaFixture } from "#test/storage/media-test-store";
import { TEST_DATABASE_URL } from "#test/support/test-db";
import { recordTelemetry } from "#test/support/telemetry";

/** Exercise pg's bigint encoding and the actual restricted media role. */
it.skipIf(TEST_DATABASE_URL === undefined)(
  "observes a positive storage size without a database name or keys",
  async () => {
    const media = await startMediaFixture();
    const recording = recordTelemetry();
    const failures: string[] = [];
    const size = watchMediaDbSize(media.pool, () => failures.push("failed"));
    try {
      await size.refresh();
      expect(failures).toEqual([]);
      const points = (await recording.metrics()).get("questify.media.db.bytes");
      expect(points).toEqual([{ attributes: {}, value: expect.any(Number) }]);
      expect(points?.[0]?.value).toBeGreaterThan(0);
    } finally {
      size.stop();
      await recording.shutdown();
      await media.close();
    }
  },
);
