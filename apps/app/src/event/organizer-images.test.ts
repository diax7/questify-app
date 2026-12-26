import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import { createImageUrls, PASSPORT_LOGO, sizeFor } from "#src/event/organizer-images.ts";

const EVENT = "11111111-2222-4333-8444-555555555555";
const IMAGE = "66666666-7777-4888-8999-aaaaaaaaaaaa";
const AT = Date.parse("2026-11-12T10:00:00Z");

const ok = (body: unknown): AuthedResult =>
  ({ kind: "ok", status: 200, body, headers: new Headers() }) as AuthedResult;

const readOne = (url: string) =>
  createImageUrls(
    async () => ok({ url, expiresAt: new Date(AT + 300_000).toISOString() }),
    () => AT,
  ).read(EVENT, IMAGE);

afterEach(() => void vi.unstubAllGlobals());

/** The app's organizer images (ADR-829): one read per image while its URL lasts, and Questify's art on any refusal. */
describe("the signed image URLs", () => {
  it("asks the event's image door for JSON once and keeps the URL until 30 seconds before it ends", async () => {
    const asked: string[] = [];
    let clock = AT;
    const urls = createImageUrls(
      async (request) => {
        asked.push(request.path);
        return ok({
          url: `https://bucket.example/${asked.length}`,
          expiresAt: new Date(AT + 300_000).toISOString(),
        });
      },
      () => clock,
    );
    expect(await urls.read(EVENT, IMAGE)).toMatchObject({ url: "https://bucket.example/1" });
    expect(await urls.read(EVENT, IMAGE)).toMatchObject({ url: "https://bucket.example/1" });
    expect(asked).toEqual([`/v1/events/${EVENT}/images/${IMAGE}`]);
    expect(urls.known(EVENT, IMAGE)?.url).toBe("https://bucket.example/1");
    clock = AT + 271_000;
    expect(urls.known(EVENT, IMAGE)).toBeUndefined();
    expect(await urls.read(EVENT, IMAGE)).toMatchObject({ url: "https://bucket.example/2" });
  });

  it("reads the small copy and the picture itself once each", async () => {
    const asked: string[] = [];
    const urls = createImageUrls(
      async ({ path }) => {
        asked.push(path);
        return ok({
          url: `https://bucket.example/${asked.length}`,
          expiresAt: new Date(AT + 300_000).toISOString(),
        });
      },
      () => AT,
    );
    const both = () => Promise.all([urls.read(EVENT, IMAGE, "small"), urls.read(EVENT, IMAGE)]);
    await both();
    await both();
    expect(asked).toEqual([
      `/v1/events/${EVENT}/images/${IMAGE}?size=small`,
      `/v1/events/${EVENT}/images/${IMAGE}`,
    ]);
    expect(urls.known(EVENT, IMAGE, "small")?.url).toBe("https://bucket.example/1");
    expect(urls.known(EVENT, IMAGE)?.url).toBe("https://bucket.example/2");
  });

  it("asks for the whole picture where the server does not know a size yet, and only then", async () => {
    const asked: string[] = [];
    const reads = async (status: number) => {
      const urls = createImageUrls(
        async ({ path }) => {
          asked.push(path.replace(/^.*images\//, ""));
          return path.includes("?")
            ? ({ kind: "error", status } as AuthedResult)
            : ok({
                url: "https://bucket.example/whole",
                expiresAt: new Date(AT + 300_000).toISOString(),
              });
        },
        () => AT,
      );
      return (await urls.read(EVENT, IMAGE, "medium"))?.url;
    };
    expect(await reads(404)).toBe("https://bucket.example/whole");
    expect(asked).toEqual([`${IMAGE}?size=medium`, IMAGE]);
    expect(await reads(503)).toBeUndefined();
    expect(asked).toHaveLength(3);
  });

  it("asks for the small copy in a place up to 200 wide", () => {
    expect([sizeFor(44), sizeFor(200), sizeFor(201)]).toEqual(["small", "small", undefined]);
  });

  it("asks the player's own passport for the logo of an event they have a stamp of", async () => {
    const asked: string[] = [];
    const urls = createImageUrls(
      async ({ path }) => {
        asked.push(path);
        return ok({
          url: "https://bucket.example/logo",
          expiresAt: new Date(AT + 300_000).toISOString(),
        });
      },
      () => AT,
    );
    await urls.read(EVENT, PASSPORT_LOGO);
    expect(asked).toEqual([`/v1/me/passport/${EVENT}/logo`]);
  });

  it("remembers which pictures were on the screen, so they need no bones the next time", () => {
    const urls = createImageUrls(
      async () => ok(undefined),
      () => AT,
    );
    expect(urls.wasDrawn("https://bucket.example/1")).toBe(false);
    urls.drew("https://bucket.example/1");
    expect(urls.wasDrawn("https://bucket.example/1")).toBe(true);
    for (let at = 0; at < 500; at += 1) urls.drew(`https://bucket.example/many/${at}`);
    expect(urls.wasDrawn("https://bucket.example/1")).toBe(false);
  });

  it("shares one read between screens that ask at once", async () => {
    let calls = 0;
    const urls = createImageUrls(
      async () => {
        calls += 1;
        return ok({
          url: "https://bucket.example/x",
          expiresAt: new Date(AT + 300_000).toISOString(),
        });
      },
      () => AT,
    );
    await Promise.all([urls.read(EVENT, IMAGE), urls.read(EVENT, IMAGE)]);
    expect(calls).toBe(1);
  });

  it("takes a link without https only from the site the app itself runs on", async () => {
    const own = "http://localhost:3301/v1/media/a";
    expect(await readOne(own)).toBeNull();
    vi.stubGlobal("location", { origin: "http://localhost:3301" });
    expect(await readOne(own)).toMatchObject({ url: own });
    expect(await readOne("http://localhost:33010/v1/media/a")).toBeNull();
    expect(await readOne("http://elsewhere.test/v1/media/a")).toBeNull();
    expect(await readOne("https://bucket.example/a")).not.toBeNull();
  });

  it("gives no URL for a refusal, no network, a sign-out, a broken answer or a URL that is not https", async () => {
    for (const result of [
      { kind: "error", status: 404, code: "not_found", body: undefined },
      { kind: "network" },
      { kind: "signed_out" },
      ok({ url: 42 }),
      ok({ url: "http://bucket.example/x", expiresAt: new Date(AT).toISOString() }),
      ok({ url: "https://bucket.example/x", expiresAt: "soon" }),
    ] as AuthedResult[]) {
      const urls = createImageUrls(
        async () => result,
        () => AT,
      );
      expect(await urls.read(EVENT, IMAGE)).toBeNull();
    }
    const failing = createImageUrls(
      () => Promise.reject(new Error("down")),
      () => AT,
    );
    expect(await failing.read(EVENT, IMAGE)).toBeNull();
  });
});
