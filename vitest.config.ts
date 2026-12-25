import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "apps/**/*.test.ts",
      "packages/**/*.test.ts",
      "scripts/**/*.test.ts",
      "ops/**/*.test.ts",
    ],
    exclude: ["**/node_modules/**", "**/dist/**"],
    passWithNoTests: false,
    globalSetup: ["apps/api/test/support/global-setup.ts"],
    // Sign-in tests do real password hashing many times; a 2-core CI runner needs more than the default 5 s.
    testTimeout: 30_000,
    // Each integration file copies a migrated database in `beforeAll` (`test/support/template-db.ts`); the upgrade tests
    // run the migrations themselves, which takes longer than the default 10 s.
    hookTimeout: 60_000,
  },
});
