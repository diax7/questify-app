import { TEST_DATABASE_URL, prepareTestDatabases } from "#test/support/test-db";

/**
 * Runs once before the first test file. Building the template takes longer than a busy machine leaves one file's set-up;
 * later runs only find it. When it fails, the tests that need a database say so themselves.
 */
export default async function setup(): Promise<void> {
  if (TEST_DATABASE_URL === undefined) return;
  await prepareTestDatabases(TEST_DATABASE_URL).catch((error: unknown) => {
    process.stderr.write(`The test database is not ready: ${String(error)}\n`);
  });
}
