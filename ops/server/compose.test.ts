// The containers of our own server (compose.yaml) and the files the kit writes for them: what must stay true whoever edits
// them. No Docker here; that the whole of it runs is what ops/server/proof shows.
import { execFileSync } from "node:child_process";
import { globSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const KIT = import.meta.dirname;
const ROOT = join(KIT, "..", "..");
const { parse } = createRequire(join(ROOT, "apps/api/package.json"))("yaml") as {
  parse: (text: string, options: { merge: boolean }) => unknown;
};
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

type Service = Readonly<{
  image: string;
  user?: string;
  ports?: string[];
  networks: string[] | Record<string, unknown>;
  cap_add?: string[];
}> &
  Record<string, unknown>;
const text = read("ops/server/compose.yaml");
const compose = parse(text, { merge: true }) as {
  services: Record<string, Service>;
  networks: Record<string, { internal?: boolean } | null>;
  volumes: Record<string, { external?: boolean }>;
};
const services = Object.entries(compose.services);
const where = (check: (service: Service) => unknown) =>
  services.filter(([, service]) => check(service)).map(([name]) => name);
const networksOf = (service: Service) =>
  Array.isArray(service.networks) ? service.networks : Object.keys(service.networks);
const on = (network: string) => where((service) => networksOf(service).includes(network));

/** The recipe of every image that is ours. */
const RECIPES: Record<string, string> = {
  QUESTIFY_API_A: "Dockerfile",
  QUESTIFY_API_B: "Dockerfile",
  QUESTIFY_TOOL: "Dockerfile",
  QUESTIFY_WEB_A: "Dockerfile.web",
  QUESTIFY_WEB_B: "Dockerfile.web",
  QUESTIFY_DATABASE_IMAGE: "ops/server/database/Dockerfile",
  QUESTIFY_MONITORING_IMAGE: "ops/monitoring/stack/Dockerfile",
};
/** A full version (PostgreSQL's has two numbers) and the digest of that very image. */
const PINNED = /^[a-z0-9./-]+:v?\d+\.\d+[a-z0-9.-]*@sha256:[0-9a-f]{64}$/;

describe("the containers", () => {
  it("open no port to the outside but the door's", () => {
    expect(where((service) => service.ports)).toEqual(["edge"]);
    expect(where((service) => service["network_mode"] ?? service["privileged"])).toEqual([]);
    expect(text).not.toMatch(/docker\.sock/);
  });

  it("let the keeper's words take their turn wherever the kit asks for one, though nothing else can be written there", () => {
    const kit = globSync("kit/*.py", { cwd: KIT }).map((file) =>
      readFileSync(join(KIT, file), "utf8"),
    );
    const asked = new Set(
      Array.from(
        kit.join("\n").matchAll(/inside\("(\w+)", "keeper"/g),
        ([, service = ""]) => service,
      ),
    );
    expect([...asked].toSorted()).toEqual(["keeper", "restored"]);
    for (const service of asked) {
      expect(compose.services[service]?.["tmpfs"], service).toContain(
        "/run/keeper:size=1m,uid=70,gid=70",
      );
      // Without it a new machine forgets the oldest erasures when copies are kept for longer than usual.
      expect(compose.services[service]?.["environment"], service).toMatchObject({
        BACKUP_LIST_DAYS: "${QUESTIFY_BACKUP_LIST_DAYS}",
      });
    }
  });

  it.each(services)(
    "%s has no rights, no room to write and no way to take the whole machine",
    (name, service) => {
      expect(service).toMatchObject({
        read_only: true,
        init: true,
        cap_drop: ["ALL"],
        security_opt: ["no-new-privileges:true"],
        mem_limit: expect.any(String),
        pids_limit: expect.any(Number),
        logging: { options: { "max-size": "50m", "max-file": "8" } },
      });
      // Caddy (the door, and the dashboard's own) does not start without the right to open low ports.
      const rights = ["edge", "monitoring"].includes(name) ? ["NET_BIND_SERVICE"] : undefined;
      expect(service.cap_add).toEqual(rights);
      // What a person starts for one job ends with it; everything else comes back by itself.
      const once = ["tool", "restored"].includes(name);
      expect(service["restart"]).toBe(once ? "no" : "unless-stopped");
    },
  );

  it.each(services)(
    "%s runs an image that is pinned, and not as root",
    (_name, { image, user }) => {
      const ours = /^\$\{([A-Z0-9_]+)(?::-none)?\}$/.exec(image)?.[1];
      if (ours === undefined) {
        expect(image).toMatch(PINNED);
        expect(user).toMatch(/^[1-9]\d*:\d+$/);
        return;
      }
      const recipe = read(RECIPES[ours] as string);
      const last = [...recipe.matchAll(/^USER (\S+)$/gm)].at(-1)?.[1];
      expect(["node", "postgres", "grafana"]).toContain(last);
      for (const [, from] of recipe.matchAll(/^FROM (\S+)/gm)) expect(from).toMatch(PINNED);
    },
  );

  it("see only the neighbours they need", () => {
    const closed = Object.entries(compose.networks).filter(([, one]) => one?.internal);
    expect(closed.map(([name]) => name)).toEqual(["inside", "data", "watch"]);
    expect(on("public")).toEqual(["edge"]);
    expect(on("data")).toEqual(["api-a", "api-b", "tool", "redis", "database", "restored"]);
    expect(networksOf(compose.services["redis"] as Service)).toEqual(["data"]);
    // The website holds no secret and talks to its API alone.
    expect(networksOf(compose.services["web-a"] as Service)).toEqual(["inside"]);
    expect(networksOf(compose.services["web-b"] as Service)).toEqual(["inside"]);
  });

  it("keep the database in volumes Docker Compose cannot throw away", () => {
    const kept = Object.entries(compose.volumes).filter(([, one]) => one.external);
    expect(kept.map(([name]) => name)).toEqual(["database", "restored"]);
  });

  it("keep few changes of a database that comes back: the disk also carries the live one", () => {
    expect(compose.services["restored"]?.["command"]).toContain("max_wal_size=1GB");
    expect(read("ops/server/database/database-run")).toMatch(/^exec postgres .* "\$@"$/m);
  });

  it("run the very PostgreSQL the tests run on", () => {
    const pins = [
      "compose.yaml",
      "ops/server/database/Dockerfile",
      ...globSync(".github/workflows/*.yml", { cwd: ROOT }),
    ].flatMap((file) => read(file).match(/postgres:\d[^\s"')]*/g) ?? []);
    expect(pins.length).toBeGreaterThan(4);
    expect(new Set(pins).size).toBe(1);
  });
});

describe("the door", () => {
  const caddyfile = read("ops/server/edge/Caddyfile");

  it("says busy in the API's own words", () => {
    const [, status, code, ar, en] =
      /export const busy = make\(\s*(\d+),\s*"(.+)",\s*"(.+)",\s*"(.+)",\s*\);/.exec(
        read("apps/api/src/auth/http-errors.ts"),
      ) ?? [];
    const said = /respond `(\{.*\})` (\d+)/.exec(caddyfile) ?? [];
    expect(JSON.parse(said[1] as string)).toEqual({ code, message: { ar, en }, details: {} });
    expect(said[2]).toBe(status);
  });

  it("changes no header of the apps, and adds none that tells who came", () => {
    // Its own two names are taken off every answer; what else it sets stands inside its own "busy" answers.
    const [outside] = caddyfile.split("handle_errors");
    expect(outside?.match(/^\s*header.*$/gm)?.map((line) => line.trim())).toEqual(["header {"]);
    expect(outside).toMatch(/^\theader \{\n\t\t-Server\n\t\t-Via\n\t\}$/m);
    expect(caddyfile).not.toMatch(/header_up|header_down|trusted_proxies/);
    expect(read("ops/server/edge/live.caddy")).not.toMatch(/header_up|header_down/);
  });

  it("writes down neither who came nor what they opened, in the visits and in its own words", () => {
    expect(caddyfile.match(/^\s*log \{$/gm)).toHaveLength(2);
    expect(caddyfile.match(/^\s*import private$/gm)).toHaveLength(2);
    expect(caddyfile.match(/^\s*format /gm)).toHaveLength(1);
    expect(caddyfile).toMatch(/request>headers delete/);
    for (const address of ["remote_ip", "client_ip"])
      expect(caddyfile).toContain(`request>${address} ip_mask 24 48`);
    const [, path] = /request>uri regexp "(.+)" "\$\{1\}"/.exec(caddyfile) as unknown as string[];
    const kept = (uri: string) => uri.replace(new RegExp(path as string), "$1");
    expect(
      [
        "/q/7H2K-A-CODE",
        "/ar/t/A-CODE?from=poster",
        "/play/join/A-CODE",
        "/v1/public/events/A-CODE",
        "/?code=A-CODE",
        "/healthz",
        // What a program may send in the place of a path, and no browser does.
        "https://questify.example/q/A-CODE",
        "HTTPS://questify.example/q/A-CODE",
        "https://questify.example?code=A-CODE",
        "A-CODE",
      ].map(kept),
    ).toEqual(["/q", "/ar/t", "/play/join", "/v1/public", "/", "/healthz", "/q", "", "", ""]);
  });
});

/** Writes every file the way `questify install` does, for four kinds of machine, and tells what came out. */
const PROGRAM = `
import base64, glob, json, os, sys
sys.path.insert(0, sys.argv[1])
from kit import catalogue, files
from kit.base import KEYS, STATE
def pem(kind):
    return f"-----BEGIN {kind}-----\\n{base64.b64encode(b'made up').decode()}\\n-----END {kind}-----"
out = []
for kind in ("everything", "no dashboard", "own certificate", "no second place"):
    s = catalogue.Settings(catalogue.catalogue())
    s.on = {key for key in s.features}
    for entry in s.entries:
        s.values[entry["name"]] = entry.get("default") or entry.get("example") or "made-up"
    for name in ("gmail.json", "fcm.json", "play-integrity.json"):
        s.values[name] = "{}"
    own = kind == "own certificate"
    s.values.update({"site.crt": pem("CERTIFICATE") if own else "", "site.key": pem("PRIVATE KEY") if own else ""})
    for name in ("site.crt", "site.key", "backup-ca.crt"):
        os.makedirs(KEYS, exist_ok=True)
        with open(f"{KEYS}/{name}", "w") as file:
            file.write(pem("CERTIFICATE"))
    s.on -= {"no dashboard": {"monitoring"}, "no second place": {"second-place"}}.get(kind, set())
    state = {"volume": "questify_database-1", "pairs": {"a": {"api": "api:1", "web": "web:1"}}}
    files.write_all(s, state)
    os.makedirs(f"{STATE}/edge", exist_ok=True)
    texts = {"live.caddy": files.live_file("b"), "closed.caddy": files.live_file(None)}
    for path in glob.glob(f"{STATE}/**/*", recursive=True):
        if os.path.isfile(path) and not path.endswith((".crt", ".key", "/probe")):
            with open(path) as file:
                texts[os.path.relpath(path, STATE)] = file.read()
    out.append([kind, texts])
print(json.dumps(out))
`;

describe("the files the kit writes", () => {
  const folder = mkdtempSync(join(tmpdir(), "questify-files-"));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  const written = new Map<string, Record<string, string>>();
  beforeAll(() => {
    const said = execFileSync("python3", ["-I", "-c", PROGRAM, KIT], {
      env: { ...process.env, QUESTIFY_ROOT: folder },
      encoding: "utf8",
    });
    for (const [kind, texts] of JSON.parse(said) as [string, Record<string, string>][])
      written.set(kind, texts);
  });
  const file = (kind: string, name: string) => written.get(kind)?.[name] as string;

  it("fill every place, whatever is switched on", () => {
    expect(written.size).toBe(4);
    const unfilled = [...written].flatMap(([kind, texts]) =>
      Object.entries(texts).flatMap(([name, content]) =>
        content
          .split("\n")
          .filter((line) => !line.startsWith("#") && /@[A-Z][A-Z_]+@|#@|None/.test(line))
          .map((line) => `${kind}, ${name}: ${line}`),
      ),
    );
    expect(unfilled).toEqual([]);
  });

  it("answer everything compose.yaml asks for, and nothing it does not", () => {
    const given = [...file("everything", "compose.env").matchAll(/^([A-Z0-9_]+)=/gm)].map(
      ([, name]) => name,
    );
    const asked = [...text.matchAll(/\$\{([A-Z0-9_]+)(:-)?/g)];
    const names = new Set(asked.map(([, name]) => name));
    expect(
      asked.filter(([, name, or]) => !or && !given.includes(name)).map(([, name]) => name),
    ).toEqual([]);
    expect(given.filter((name) => !names.has(name) && name !== "COMPOSE_PROJECT_NAME")).toEqual([]);
  });

  it("leave out what is switched off", () => {
    expect(file("no dashboard", "edge/Caddyfile")).not.toMatch(/monitoring:8080/);
    expect(file("everything", "edge/Caddyfile")).toMatch(/monitoring:8080/);
    expect(file("no second place", "database/pgbackrest.conf")).not.toMatch(/^repo2/m);
    expect(file("everything", "database/pgbackrest.conf")).toMatch(
      /^repo2-cipher-type=aes-256-cbc$/m,
    );
    // What the changes leave with while the second place does not answer (database/pgbackrest-push).
    const alone = file("everything", "database/pgbackrest-local.conf");
    expect(alone).toMatch(/^repo1-cipher-type=aes-256-cbc$/m);
    expect(alone).not.toMatch(/^repo2/m);
    expect(file("own certificate", "edge/Caddyfile")).toMatch(/tls \/etc\/caddy\/site\.crt/);
    expect(file("everything", "edge/Caddyfile")).not.toMatch(/^\s*tls /m);
  });

  it("send the visitors to one pair at a time, or to nobody", () => {
    expect(file("everything", "live.caddy")).toMatch(/api-b:3000[\s\S]*web-b:3000/);
    expect(file("everything", "live.caddy")).not.toMatch(/-a:3000/);
    expect(file("everything", "closed.caddy")).not.toMatch(/reverse_proxy/);
  });
});
