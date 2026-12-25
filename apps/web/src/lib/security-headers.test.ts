import { describe, expect, it } from "vitest";
import {
  PAGE_HEADERS,
  contentSecurityPolicy,
  mediaSource,
  isKioskPath,
  isPlayPath,
  isPlayPreview,
  pageHeaders,
  playContentSecurityPolicy,
  playPreviewPolicy,
} from "#src/lib/security-headers.ts";

describe("contentSecurityPolicy", () => {
  it("allows scripts only with this request's nonce in production, and nothing that evaluates text", () => {
    const policy = contentSecurityPolicy("abc123", false);
    expect(policy).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(policy).not.toContain("unsafe-eval");
    expect(policy).not.toContain("ws:");
  });

  it("closes plugins, framing, base rewrites and foreign form targets", () => {
    const policy = contentSecurityPolicy("n", false);
    for (const rule of [
      "default-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "connect-src 'self'",
    ]) {
      expect(policy).toContain(rule);
    }
  });

  it("adds what hot reload needs only in development", () => {
    const policy = contentSecurityPolicy("n", true);
    expect(policy).toContain("'unsafe-eval'");
    expect(policy).toContain("connect-src 'self' ws:");
  });

  it("shows pictures from the photo bucket's one host only when it is set (T-301b)", () => {
    expect(contentSecurityPolicy("n", false)).toContain("img-src 'self' data:;");
    const media = mediaSource("Questify-Media-Staging.s3.riyadh-1.example.test");
    expect(media).toBe("https://questify-media-staging.s3.riyadh-1.example.test");
    expect(contentSecurityPolicy("n", false, false, media)).toContain(
      "img-src 'self' data: https://questify-media-staging.s3.riyadh-1.example.test;",
    );
    expect(mediaSource("s3.example.test:9443")).toBe("https://s3.example.test:9443");
    for (const bad of [
      undefined,
      "",
      "*",
      "*.example.test",
      "https://s3.example.test",
      "s3.example.test/path",
      "s3 example.test",
      "localhost",
      "s3.example.test; script-src *",
    ]) {
      expect(mediaSource(bad), String(bad)).toBeUndefined();
    }
  });
});

describe("PAGE_HEADERS", () => {
  it("never lets a page be cached and turns off sniffing, referrers and device features", () => {
    expect(Object.fromEntries(PAGE_HEADERS)).toMatchObject({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    expect(Object.fromEntries(PAGE_HEADERS)["Permissions-Policy"]).toContain("camera=()");
  });

  it("sends HSTS for a year with subdomains on every page, the kiosk pages included", () => {
    for (const path of ["/en/station", "/en/kiosk"]) {
      expect(Object.fromEntries(pageHeaders(path))["Strict-Transport-Security"], path).toBe(
        "max-age=31536000; includeSubDomains",
      );
    }
  });
});

describe("the kiosk pages (T-309b, ADR-245)", () => {
  it("are the two exact paths, never a sub-path or another page", () => {
    expect(isKioskPath("/ar/kiosk")).toBe(true);
    expect(isKioskPath("/en/kiosk")).toBe(true);
    for (const path of [
      "/en/kiosk/x",
      "/en/kiosks",
      "/en/station",
      "/kiosk",
      "/fr/kiosk",
      "/en/kiosk/",
    ]) {
      expect(isKioskPath(path), path).toBe(false);
    }
  });

  it("alone may use the camera, and nothing else", () => {
    const kiosk = Object.fromEntries(pageHeaders("/en/kiosk"))["Permissions-Policy"];
    expect(kiosk).toBe("camera=(self), microphone=(), geolocation=(), payment=(), usb=()");
    expect(Object.fromEntries(pageHeaders("/en/station"))["Permissions-Policy"]).toContain(
      "camera=()",
    );
    expect(pageHeaders("/ar/sign-in")).toBe(PAGE_HEADERS);
    expect(Object.fromEntries(pageHeaders("/ar/kiosk"))["Cache-Control"]).toBe("no-store");
  });

  it("alone may compile WebAssembly, never evaluate text", () => {
    const kiosk = contentSecurityPolicy("n", false, true);
    expect(kiosk).toContain("script-src 'self' 'nonce-n' 'strict-dynamic' 'wasm-unsafe-eval'");
    expect(kiosk).not.toContain("'unsafe-eval'");
    expect(kiosk).toContain("connect-src 'self'");
    expect(contentSecurityPolicy("n", false)).not.toContain("wasm-unsafe-eval");
  });
});

describe("the player web build at /play (T-803 P3, FR-1816)", () => {
  it("covers /play and its pages, never a lookalike", () => {
    for (const path of ["/play", "/play/", "/play/event/1"]) {
      expect(isPlayPath(path), path).toBe(true);
    }
    for (const path of ["/", "/en/play", "/player", "/playground", "/en/kiosk"]) {
      expect(isPlayPath(path), path).toBe(false);
    }
  });

  it("runs only scripts of this origin and WebAssembly, with no nonce and nothing that evaluates text", () => {
    const policy = playContentSecurityPolicy();
    expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(policy).not.toMatch(/nonce|strict-dynamic|'unsafe-eval'/u);
  });

  it("lets styles be inline and pictures be data or blob, and keeps the rest closed", () => {
    const rules = playContentSecurityPolicy().split("; ");
    for (const rule of [
      "default-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ]) {
      expect(rules, rule).toContain(rule);
    }
  });

  it("permits only configured media images on the player, with a closed default", () => {
    const rules = playContentSecurityPolicy("Media.Example.test:9345").split("; ");
    expect(rules.filter((rule) => rule.includes("media.example.test"))).toEqual([
      "img-src 'self' data: blob: https://media.example.test:9345/v1/media/",
    ]);
    for (const host of [
      "*.example.test",
      "example.test; script-src *",
      "https://example.test",
      "example.test/path",
      "",
    ]) {
      expect(playContentSecurityPolicy(host)).toEqual(playContentSecurityPolicy());
    }
  });

  it("allows the camera and location for this origin on /play only, microphone never", () => {
    const play = Object.fromEntries(pageHeaders("/play"))["Permissions-Policy"];
    expect(play).toBe("camera=(self), microphone=(), geolocation=(self), payment=(), usb=()");
    expect(Object.fromEntries(pageHeaders("/play/x"))["Permissions-Policy"]).toBe(play);
    for (const path of ["/en/sign-in", "/en/kiosk", "/ar/station"]) {
      expect(Object.fromEntries(pageHeaders(path))["Permissions-Policy"], path).not.toContain(
        "geolocation=(self)",
      );
    }
  });

  it("keeps index.html out of every cache and sends the other page headers", () => {
    expect(Object.fromEntries(pageHeaders("/play"))).toMatchObject({
      "Cache-Control": "no-store",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
  });
});

const EVENT = "/play/event/7c57b3fb-db03-4ecd-9d13-0e18c56ed62c";
const asked = (address: string): boolean =>
  isPlayPreview(new URL(address, "https://questify.example.test"));

/** A policy's rules by name. */
const rulesOf = (policy: string): ReadonlyMap<string, string> =>
  new Map(
    policy.split("; ").map((rule) => {
      const [name = "", ...values] = rule.split(" ");
      return [name, values.join(" ")];
    }),
  );

describe("the dashboard's phone, a player page that may be framed", () => {
  it("is one event's first screen asked for with exactly one preview=1", () => {
    expect(asked(`${EVENT}?preview=1`)).toBe(true);
    expect(asked(`${EVENT}?preview=1&lang=ar`)).toBe(true);
    for (const address of [
      EVENT,
      `${EVENT}?preview=0`,
      `${EVENT}?preview=`,
      `${EVENT}?preview=true`,
      `${EVENT}?preview=1&preview=1`,
      `${EVENT}?preview=1&preview=0`,
      `${EVENT}?Preview=1`,
      `${EVENT}/?preview=1`,
      `${EVENT}/quests?preview=1`,
      "/play?preview=1",
      "/play/event/9?preview=1",
      "/play/sign-in?preview=1",
      "/en/sign-in?preview=1",
      `/en${EVENT}?preview=1`,
    ]) {
      expect(asked(address), address).toBe(false);
    }
  });

  it("changes only what lets it be framed and what it could reach", () => {
    const play = rulesOf(playContentSecurityPolicy("media.example.test"));
    const phone = rulesOf(playPreviewPolicy("media.example.test"));
    const changed = [...phone].filter(([name, value]) => play.get(name) !== value);
    expect(Object.fromEntries(changed)).toEqual({
      "connect-src": "'none'",
      "form-action": "'none'",
      "worker-src": "'none'",
      "frame-ancestors": "'self'",
      sandbox: "allow-scripts",
    });
    expect([...play.keys()].filter((name) => !phone.has(name))).toEqual([]);
  });

  it("gives it no camera, no microphone and no location", () => {
    expect(pageHeaders(EVENT, true)).toBe(PAGE_HEADERS);
    expect(Object.fromEntries(pageHeaders(EVENT, true))["Permissions-Policy"]).toBe(
      "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    );
  });

  it("no page may be framed unless it can reach nothing and has no origin, storage or cookie", () => {
    const media = "https://media.example.test";
    const policies = {
      dashboard: contentSecurityPolicy("n", false, false, media),
      development: contentSecurityPolicy("n", true, false, media),
      kiosk: contentSecurityPolicy("n", false, true, media),
      play: playContentSecurityPolicy("media.example.test"),
      phone: playPreviewPolicy("media.example.test"),
      phoneWithoutMedia: playPreviewPolicy(),
    };
    const framed = Object.entries(policies).filter(
      ([, policy]) => rulesOf(policy).get("frame-ancestors") !== "'none'",
    );
    expect(framed.map(([name]) => name)).toEqual(["phone", "phoneWithoutMedia"]);
    for (const [name, policy] of framed) {
      const rules = rulesOf(policy);
      expect(rules.get("frame-ancestors"), name).toBe("'self'");
      expect(rules.get("connect-src"), name).toBe("'none'");
      expect(rules.get("form-action"), name).toBe("'none'");
      expect(rules.get("sandbox"), name).toBe("allow-scripts");
    }
  });

  it("the dashboard frames its own origin only, so what it tells the phone cannot reach another site", () => {
    const rules = rulesOf(contentSecurityPolicy("n", false));
    expect(rules.get("default-src")).toBe("'self'");
    expect(rules.has("frame-src")).toBe(false);
    expect(rules.has("child-src")).toBe(false);
  });
});
