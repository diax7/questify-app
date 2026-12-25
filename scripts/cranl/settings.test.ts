// The report on an environment file's settings (settings.mjs), by the list the kit of our own server uses too.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..", "..");
const { main } = await import(join(import.meta.dirname, "infra.mjs"));

const root = mkdtempSync(join(tmpdir(), "questify-cranl-settings-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

type Env = Record<string, unknown>;
const noNetwork = () => Promise.reject(new Error("this command asks nobody"));

/** What the command says about the file of an environment, after a change to the settings of its apps, and its exit code. */
async function settings(
  environment: string,
  change: (env: Record<string, Env>) => void = () => {},
) {
  cpSync(join(ROOT, "ops", "cranl"), join(root, "ops", "cranl"), { recursive: true });
  const path = join(root, "ops", "cranl", `${environment}.json`);
  const spec = JSON.parse(readFileSync(path, "utf8"));
  change(Object.fromEntries(Object.entries<any>(spec.apps).map(([app, one]) => [app, one.env])));
  writeFileSync(path, JSON.stringify(spec));
  const said: string[] = [];
  const print = (line: string) => said.push(line);
  const code = await main(["settings", environment], { env: {}, fetch: noNetwork, root, print });
  return { code, said: said.join("\n") };
}

describe("the settings of an environment file", () => {
  it.each(["staging", "production"])("lack nothing in %s.json", async (environment) => {
    const { code, said } = await settings(environment);
    expect(said).not.toContain("STOP");
    expect(code).toBe(0);
  });

  it("are said to leave a feature off, with every name it needs, until all of them are there", async () => {
    const names = ["ALERT_SMTP_HOST", "ALERT_SMTP_USER", "ALERT_SMTP_PASSWORD", "ALERT_MAIL_FROM"];
    const some = await settings("production", ({ monitoring }) => {
      for (const name of names)
        Object.assign(monitoring as Env, { [name]: { secret: "operator" } });
    });
    expect(some.said).toContain("OFF   Alerts by email. No alert is sent by email.");
    expect(some.said).toContain("      Needs: monitoring ALERT_MAIL_TO\n");
    const all = await settings("production", ({ monitoring }) => {
      for (const name of [...names, "ALERT_MAIL_TO"])
        Object.assign(monitoring as Env, { [name]: { secret: "operator" } });
    });
    expect(all.said).not.toContain("Alerts by email");
    expect(all.code).toBe(0);
  });

  it("are refused when one is missing, unknown or retired", async () => {
    const { code, said } = await settings("staging", ({ api, web }) => {
      delete api?.["QR_SECRET"];
      Object.assign(api as Env, { S3_BUCKET: "old" });
      Object.assign(web as Env, { DASHBORD_ORIGIN: "https://typing.example" });
    });
    expect(code).toBe(2);
    expect(said).toContain("STOP  api QR_SECRET: missing");
    expect(said).toContain("STOP  api S3_BUCKET: ");
    expect(said).toContain("STOP  web DASHBORD_ORIGIN: nothing reads it");
    expect(said).toContain("3 to mend in ops/cranl/staging.json.");
  });

  it("are refused when a secret stands in the file, which is public", async () => {
    const { code, said } = await settings("production", ({ api, web }) => {
      Object.assign(api as Env, {
        MSEGAT_API_KEY: "in-the-open",
        REDIS_URL: { template: "redis://x" },
      });
      Object.assign(web as Env, { MEDIA_HOST: "api.example.test" });
    });
    expect(code).toBe(2);
    expect(said).toContain(
      'STOP  api MSEGAT_API_KEY: never its value; write {"secret": "operator"}',
    );
    expect(said).toContain("STOP  api REDIS_URL: never its value");
    expect(said).toContain("2 to mend in ops/cranl/production.json.");
  });

  it("are named, and their values never shown", async () => {
    const { said } = await settings("production", (apps) => {
      for (const env of Object.values(apps)) {
        for (const name of Object.keys(env)) env[name] = "a-value-nobody-may-see";
      }
      Object.assign(apps["web"] as Env, { STRANGER: "a-value-nobody-may-see" });
    });
    expect(said).toContain("web STRANGER");
    expect(said).not.toContain("a-value-nobody-may-see");
  });
});
