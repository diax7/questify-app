import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// deploy-staging.py talks to CranL through cranl_api.py; here CRANL_API_URL points at a local server that records
// every request, so no test reaches CranL.
const SCRIPT = join(import.meta.dirname, "deploy-staging.py");
const COMMIT = "0123456789abcdef0123456789abcdef01234567";

let server: Server;
let base: string;
let requests: { method: string; path: string; body: unknown }[];

beforeEach(async () => {
  requests = [];
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const body = chunks.length === 0 ? null : JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const path = (req.url ?? "").replace(/^\/api\/v1\/apps\/[0-9a-f-]+/, "");
      requests.push({ method: req.method ?? "", path, body });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ deployments: [{ status: "succeeded", created_at: "2026-12-24" }] }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function step(...args: string[]): Promise<{ code: number; err: string }> {
  return new Promise((resolve) => {
    const env = { PATH: process.env["PATH"], CRANL_API_KEY: "test-key", CRANL_API_URL: base };
    execFile("python3", [SCRIPT, ...args], { env }, (error, _out, err) =>
      resolve({ code: error === null ? 0 : 1, err }),
    );
  });
}

describe("deploy-staging.py, the release marker (docs/RELEASE.md)", () => {
  it("names the version before it is built", async () => {
    expect(await step("release", COMMIT)).toEqual({ code: 0, err: "" });
    expect(requests).toEqual([
      { method: "PATCH", path: "/env", body: { variables: { RELEASE_SHA: COMMIT } } },
    ]);
  });

  it("puts the marker back before the API goes back, so /healthz never names the version left", async () => {
    expect((await step("rollback-api", COMMIT)).code).toBe(0);
    expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "PATCH /env",
      "POST /rollback",
      "GET /deployments?limit=1",
    ]);
    expect(requests[0]!.body).toEqual({ variables: { RELEASE_SHA: COMMIT } });
  });

  it.each([[[]], [["0123456"]], [[COMMIT, "extra"]]])(
    "asks for the whole commit and changes nothing without it: %j",
    async (args) => {
      const result = await step("rollback-api", ...args);
      expect(result.code).toBe(1);
      expect(result.err).toContain("rollback-api <commit>");
      expect(requests).toEqual([]);
    },
  );

  it("goes back on the web app without touching the API's marker", async () => {
    expect((await step("rollback-web")).code).toBe(0);
    expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "POST /rollback",
      "GET /deployments?limit=1",
    ]);
  });
});
