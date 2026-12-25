import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type Env = Readonly<Record<string, unknown>>;
type Spec = Readonly<{ apps: Readonly<{ api: { env: Env }; web: { env: Env } }> }>;
const root = join(import.meta.dirname, "..", "..");
const read = (...path: string[]) => readFileSync(join(root, ...path), "utf8");
const numberIn = (text: string, name: string) =>
  Number(new RegExp(`const ${name} = ([\\d_]+);`).exec(text)?.[1]?.replaceAll("_", ""));

/** PostgreSQL's own default; CranL's real limit is not known (Q-630). Three stay reserved for its administrator. */
const CONNECTIONS = 100 - 3;

describe.each(["production", "staging"])("the limits of the %s environment (ADR-851)", (name) => {
  const { api, web } = (JSON.parse(read("ops", "cranl", `${name}.json`)) as Spec).apps;

  it("gives the API connections that two processes can hold twice, which a deploy does", () => {
    const push = numberIn(read("apps", "api", "src", "server.ts"), "PUSH_POOL_SIZE");
    const pool = Number(api.env["DATABASE_POOL_SIZE"]);
    expect(push).toBe(3);
    // More than the timed jobs can hold at once, so a request always finds one (`apps/api/src/server.ts`).
    expect(pool).toBeGreaterThanOrEqual(20);
    expect(2 * 2 * (pool + push)).toBeLessThanOrEqual(CONNECTIONS);
    // The load test measures the same number, however it is started.
    const load = read("apps", "api", "test", "load", "server.ts");
    expect(numberIn(load, "PRODUCTION_POOL_SIZE")).toBe(pool);
  });

  it("keeps idle connections of the web server as long as the API keeps its own", () => {
    const keepAlive = numberIn(read("apps", "api", "src", "app.ts"), "KEEP_ALIVE_MS");
    expect(keepAlive).toBeGreaterThan(120_000);
    expect(web.env["KEEP_ALIVE_TIMEOUT"]).toBe(String(keepAlive));
  });
});
