import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { calendarLink, joinLink } from "@questify/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_ID, APP_PATHS } from "#src/app/.well-known/app-links.ts";
import { GET as appleRoute } from "#src/app/.well-known/apple-app-site-association/route.ts";
import { GET as androidRoute } from "#src/app/.well-known/assetlinks.json/route.ts";

const KEY = Array.from({ length: 32 }, (_, index) => (index + 160).toString(16)).join(":");

afterEach(() => vi.unstubAllEnvs());

describe.each([
  ["APPLE_TEAM_ID", appleRoute, "ABCDE12345", ["ABCDE1234", "abcde12345", "ABCDE12345."]],
  ["ANDROID_CERT_SHA256", androidRoute, KEY, [KEY.slice(3), KEY.replaceAll(":", ""), `${KEY},`]],
])("the file behind %s", (setting, GET, value, wrong) => {
  it.each([undefined, ""])("is not there while the setting is %o", (unset) => {
    vi.stubEnv(setting, unset);
    const answer = GET();
    expect(answer.status).toBe(404);
    expect(answer.headers.get("cache-control")).toBe("no-store");
  });

  it("is JSON at this very address once it is set", () => {
    vi.stubEnv(setting, value);
    const answer = GET();
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("application/json");
    expect(answer.headers.get("cache-control")).toBe("public, max-age=3600");
  });

  it.each(wrong)("names the setting when it is wrong: %s", (typo) => {
    vi.stubEnv(setting, typo);
    expect(() => GET()).toThrow(setting);
  });
});

describe("what the files say", () => {
  it("tells an iPhone which app opens which addresses", async () => {
    vi.stubEnv("APPLE_TEAM_ID", "ABCDE12345");
    expect(await appleRoute().json()).toEqual({
      applinks: {
        details: [
          {
            appIDs: ["ABCDE12345.app.questify.mobile"],
            components: [
              { "/": "/ar/e/*" },
              { "/": "/en/e/*" },
              { "/": "/ar/op" },
              { "/": "/en/op" },
            ],
          },
        ],
      },
    });
  });

  it("tells Android which app it is, by every key it is signed with", async () => {
    const other = KEY.replace("a0", "00");
    vi.stubEnv("ANDROID_CERT_SHA256", `${KEY}, ${other}`);
    expect(await androidRoute().json()).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "app.questify.mobile",
          sha256_cert_fingerprints: [KEY.toUpperCase(), other.toUpperCase()],
        },
      },
    ]);
  });
});

/** Every page of this site, as an address: `/ar/e/[code]/rules`. */
function pages(): string[] {
  const folder = join(import.meta.dirname, "../app/[lang]");
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => /(?:^|\/)page\.tsx$/.test(file))
    .flatMap((file) => {
      const path = relative(".", dirname(file));
      return ["/ar", "/en"].map((language) => (path === "" ? language : `${language}/${path}`));
    })
    .toSorted();
}

const opensTheApp = (page: string): boolean =>
  APP_PATHS.some((path) =>
    path.endsWith("*") ? page.startsWith(path.slice(0, -1)) : page === path,
  );

describe("the addresses the app opens", () => {
  it("are the ones the app itself asks Android for, on the site's one host", () => {
    const { expo } = JSON.parse(
      readFileSync(join(import.meta.dirname, "../../../app/app.json"), "utf8"),
    );
    expect([expo.ios.bundleIdentifier, expo.android.package]).toEqual([APP_ID, APP_ID]);
    const [{ data }]: [{ data: { path?: string; pathPrefix?: string }[] }] =
      expo.android.intentFilters;
    expect(data.map(({ path, pathPrefix }) => path ?? `${pathPrefix}*`)).toEqual([...APP_PATHS]);
  });

  it("are the invitation, its rules and the team's link: every other page stays in the browser", () => {
    expect(pages()).toEqual(
      expect.arrayContaining(["/ar/opt-out", "/en/console", "/en/q/[token]"]),
    );
    expect(pages().filter(opensTheApp)).toEqual([
      "/ar/e/[code]",
      "/ar/e/[code]/rules",
      "/ar/op",
      "/en/e/[code]",
      "/en/e/[code]/rules",
      "/en/op",
    ]);
  });

  it("leave out the event's calendar file, which the app itself opens for the phone's calendar", () => {
    const paths = (["ar", "en"] as const).flatMap((language) =>
      [joinLink("LANTERN", language), calendarLink("LANTERN", language)].map(
        (link) => new URL(link).pathname,
      ),
    );
    expect(paths.filter(opensTheApp)).toEqual(["/ar/e/LANTERN", "/en/e/LANTERN"]);
  });
});
