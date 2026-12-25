// The monitoring of our own server is the one of ops/monitoring/stack with two additions: the numbers of the keeper of the
// copies, and the alerts about this server.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..", "..");
const { parse } = createRequire(join(ROOT, "apps/api/package.json"))("yaml") as {
  parse: (text: string) => any;
};
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const rules = parse(read("ops/server/monitoring/server.rules.yml")).groups.flatMap(
  (group: { rules: unknown[] }) => group.rules,
) as {
  alert: string;
  expr: string;
  labels: { severity: string };
  annotations: { runbook: string };
}[];

describe("the monitoring of our own server", () => {
  it("collects what the shared one collects, the keeper's numbers and nothing else", () => {
    const shared = parse(read("ops/monitoring/stack/prometheus.yml"));
    const ours = parse(read("ops/server/monitoring/prometheus.yml"));
    expect(ours).toEqual({
      ...shared,
      rule_files: [...shared.rule_files, "/etc/prometheus/server.rules.yml"],
      scrape_configs: [
        ...shared.scrape_configs,
        {
          job_name: "keeper",
          fallback_scrape_protocol: "PrometheusText0.0.4",
          static_configs: [{ targets: ["keeper:9100"] }],
        },
      ],
    });
  });

  it("asks only for numbers the keeper writes", () => {
    const keeper = read("ops/server/database/keeper");
    const asked = new Set(rules.flatMap((rule) => rule.expr.match(/questify_[a-z_]+/g) ?? []));
    expect(asked.size).toBeGreaterThan(5);
    expect([...asked].filter((name) => !keeper.includes(name))).toEqual([]);
  });

  it("sends the test alert alone and at once: beside a ringing alert it would come minutes after the command gave up", () => {
    const people = read("ops/server/kit/people.py");
    const name = /^TEST_ALERT = "(\w+)"$/m.exec(people)?.[1];
    expect(people).toContain('name = f"{TEST_ALERT}{');
    const [first] = parse(read("ops/monitoring/stack/alertmanager.yml.in")).route.routes;
    expect(first).toEqual({
      matchers: [`alertname=~"${name}.*"`],
      receiver: "page",
      group_by: ["alertname"],
      group_wait: "5s",
    });
  });

  it("says for every alert how loud it is and where the page about it is", () => {
    const page = read("docs/SERVER.md").toLowerCase();
    for (const { alert, labels, annotations } of rules) {
      expect(["page", "warning", "info"], alert).toContain(labels.severity);
      expect(annotations.runbook).toBe(`docs/SERVER.md#${alert.toLowerCase()}`);
      expect(page, `docs/SERVER.md has no entry for ${alert}`).toContain(
        `### ${alert.toLowerCase()}\n`,
      );
    }
  });
});
